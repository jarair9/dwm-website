import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Closes expired auctions via the `close_all_expired_auctions` RPC.
 *
 * Callers:
 * - Vercel Cron (GET, verified with CRON_SECRET) — see vercel.json
 * - Admin manual trigger (POST, requires admin role)
 */
export async function GET(request: NextRequest) {
  // Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}` when the env var
  // is configured. If no secret is set, only allow the Vercel cron header in
  // non-production (fail closed in production so a spoofed header cannot
  // trigger work).
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  const authorized = cronSecret
    ? authHeader === `Bearer ${cronSecret}`
    : process.env.NODE_ENV !== "production" &&
      request.headers.has("x-vercel-cron");

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return closeExpired();
}

export async function POST() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("auth_id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return closeExpired();
}

async function closeExpired() {
  try {
    const supabase = await createClient();

    // Single batch call instead of per-lot RPC loop
    const { data: closedCount, error } = await supabase.rpc(
      "close_all_expired_auctions"
    );

    if (error) {
      console.error("Close expired error:", error);
      return NextResponse.json(
        { error: "Failed to close auctions" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, closed: closedCount || 0 });
  } catch (error) {
    console.error("close-expired failed:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
