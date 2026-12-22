import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "@/components/login-form";

const ERROR_MESSAGES: Record<string, string> = {
  verification_failed:
    "That confirmation link is invalid or has expired. Request a new email and try again.",
  auth_callback_failed:
    "We could not complete sign-in. Please try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; redirect?: string }>;
}) {
  const { error, message, redirect } = await searchParams;
  const isAdminLogin =
    redirect === "/admin" || redirect?.startsWith("/admin/") === true;

  return (
    <div>
      <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
        Welcome Back
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Sign in to place bids and track your auctions.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {ERROR_MESSAGES[error] ?? "Something went wrong. Please try again."}
        </div>
      )}

      {message === "check_email" && (
        <div
          role="status"
          className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          Check your inbox to verify your email, then sign in below.
        </div>
      )}

      <Suspense fallback={<div className="mt-8 space-y-5">Loading...</div>}>
        <LoginForm />
      </Suspense>

      {!isAdminLogin && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
          >
            Create one
          </Link>
        </p>
      )}
    </div>
  );
}
