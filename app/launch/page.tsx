"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { buildAuthorizeUrl } from "@/lib/smart";

const DEFAULT_ISS = "https://launch.smarthealthit.org/v/r4/fhir";
const CLIENT_ID = "agadia_pas_prototype_app";
const SCOPE =
  "launch launch/patient patient/Patient.read patient/Encounter.read patient/Coverage.read openid fhirUser offline_access";

function LaunchInner() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("Discovering SMART configuration…");

  useEffect(() => {
    const iss = searchParams.get("iss") || DEFAULT_ISS;
    const launch = searchParams.get("launch");
    const redirectUri =
      typeof window !== "undefined"
        ? `${window.location.origin}/callback`
        : "";

    buildAuthorizeUrl({ iss, launch, clientId: CLIENT_ID, redirectUri, scope: SCOPE })
      .then((url) => {
        setStatus("Redirecting to authorization server…");
        window.location.href = url;
      })
      .catch((err) => {
        setError(err.message || String(err));
      });
  }, [searchParams]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-8">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-semibold">Agadia Hub Services — Prior Auth App</h1>
        {error ? (
          <div className="bg-red-950 border border-red-800 rounded-lg p-4 text-red-200 text-sm text-left">
            <p className="font-semibold mb-1">Launch failed</p>
            <p>{error}</p>
          </div>
        ) : (
          <p className="text-slate-400 text-sm">{status}</p>
        )}
      </div>
    </main>
  );
}

export default function LaunchPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100">
          Loading…
        </main>
      }
    >
      <LaunchInner />
    </Suspense>
  );
}
