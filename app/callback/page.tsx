"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { exchangeCodeForToken } from "@/lib/smart";

function CallbackInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [asyncError, setAsyncError] = useState<string | null>(null);

  // Derived synchronously from the URL — not effect state — so no setState-in-effect issue.
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");
  const syncError = oauthError
    ? `${oauthError}: ${searchParams.get("error_description") || ""}`
    : !code || !state
    ? "Missing authorization code or state in callback."
    : null;

  useEffect(() => {
    if (syncError) return;
    const redirectUri =
      typeof window !== "undefined" ? `${window.location.origin}/callback` : "";

    exchangeCodeForToken({ code: code!, state: state!, redirectUri })
      .then(() => {
        router.push("/dashboard");
      })
      .catch((err) => setAsyncError(err.message || String(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, state, syncError, router]);

  const error = syncError || asyncError;

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-8">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-semibold">Completing sign-in…</h1>
        {error ? (
          <div className="bg-red-950 border border-red-800 rounded-lg p-4 text-red-200 text-sm text-left">
            <p className="font-semibold mb-1">Token exchange failed</p>
            <p>{error}</p>
            <p className="mt-2">
              <a href="/dashboard" className="text-emerald-400 underline underline-offset-2">
                Open the Provider App in demo mode instead →
              </a>
            </p>
          </div>
        ) : (
          <p className="text-slate-400 text-sm">Exchanging authorization code for an access token…</p>
        )}
      </div>
    </main>
  );
}

export default function CallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100">
          Loading…
        </main>
      }
    >
      <CallbackInner />
    </Suspense>
  );
}
