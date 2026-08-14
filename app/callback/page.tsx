"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { exchangeCodeForToken } from "@/lib/smart";

function CallbackInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const oauthError = searchParams.get("error");
    const redirectUri =
      typeof window !== "undefined" ? `${window.location.origin}/callback` : "";

    if (oauthError) {
      setError(`${oauthError}: ${searchParams.get("error_description") || ""}`);
      return;
    }
    if (!code || !state) {
      setError("Missing authorization code or state in callback.");
      return;
    }

    exchangeCodeForToken({ code, state, redirectUri })
      .then(() => {
        router.push("/dashboard");
      })
      .catch((err) => setError(err.message || String(err)));
  }, [searchParams, router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-8">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-semibold">Completing sign-in…</h1>
        {error ? (
          <div className="bg-red-950 border border-red-800 rounded-lg p-4 text-red-200 text-sm text-left">
            <p className="font-semibold mb-1">Token exchange failed</p>
            <p>{error}</p>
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
