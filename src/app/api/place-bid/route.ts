import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

const placeBidSchema = z.object({
  auction_id: z.string().uuid("Invalid auction ID"),
  amount: z
    .number()
    .positive("Bid amount must be positive")
    .max(10_000_000, "Bid amount exceeds maximum allowed")
    .finite("Bid amount must be a finite number"),
});

export async function POST(request: NextRequest) {
  // Reject cross-site form posts (defense in depth alongside SameSite cookies).
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { success: false, message: "Invalid request origin" },
      { status: 403 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return NextResponse.json(
      { success: false, message: "Expected application/json" },
      { status: 415 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Malformed JSON body" },
      { status: 400 }
    );
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, message: "Authentication required" },
        { status: 401 }
      );
    }

    // Rate limit: 5 bids per 10 seconds per user
    const rateLimit = await checkRateLimit(`bid:${user.id}`, 5, 10);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many bid attempts. Please wait a moment.",
        },
        { status: 429 }
      );
    }

    const parsed = placeBidSchema.safeParse(body);
    if (!parsed.success) {
      const message =
        parsed.error.issues[0]?.message || "Invalid request data";
      return NextResponse.json(
        { success: false, message },
        { status: 400 }
      );
    }

    const { auction_id, amount } = parsed.data;

    // Verify lot exists and is open for bidding.
    // Fail closed: only explicitly-bidable statuses are accepted, and the
    // time window is re-checked here so a missed status value or an RPC
    // without time validation cannot accept early/late bids.
    const { data: lot, error: lotError } = await supabase
      .from("lots")
      .select("status, start_time, end_time")
      .eq("id", auction_id)
      .single();

    if (lotError || !lot) {
      return NextResponse.json(
        { success: false, message: "Lot not found" },
        { status: 404 }
      );
    }

    const BIDDABLE_STATUSES = new Set(["live", "active"]);

    if (!BIDDABLE_STATUSES.has(lot.status)) {
      return NextResponse.json(
        {
          success: false,
          message:
            lot.status === "scheduled" || lot.status === "upcoming"
              ? "This auction has not started yet"
              : "This auction is not open for bidding",
        },
        { status: 400 }
      );
    }

    const now = Date.now();
    if (lot.start_time && now < new Date(lot.start_time).getTime()) {
      return NextResponse.json(
        { success: false, message: "This auction has not started yet" },
        { status: 400 }
      );
    }

    if (lot.end_time && now >= new Date(lot.end_time).getTime()) {
      return NextResponse.json(
        { success: false, message: "This auction has ended" },
        { status: 400 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .eq("auth_id", user.id)
      .single();

    if (!profile?.full_name || !profile?.email || !profile?.phone) {
      return NextResponse.json(
        {
          success: false,
          message: "Please complete your profile before placing a bid",
          requiresProfile: true,
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc("place_bid", {
      p_lot_id: auction_id,
      p_amount: amount,
      p_user_id: profile.id,
      p_bidder_name: profile.full_name || profile.email,
      p_user_key: profile.id,
    });

    if (error) {
      console.error("RPC error:", error.message);
      return NextResponse.json(
        { success: false, message: "Failed to place bid" },
        { status: 500 }
      );
    }

    if (!data?.ok) {
      return NextResponse.json(
        {
          success: false,
          message: data?.message || "Bid failed",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Bid placed successfully",
      current_bid: data.current_bid,
    });
  } catch (error) {
    console.error("place-bid failed:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

/** Compare the Origin header with the request host (behind proxies). */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host");
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}
