"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { exchangeCodeForToken, refreshAccessToken, fhirGet, loadSession, SmartSession } from "@/lib/smart";

interface PatientRecord {
  name?: { given?: string[]; family?: string }[];
  birthDate?: string;
}
interface ClaimBundle {
  total?: number;
  entry?: { resource: Record<string, unknown> }[];
}

function PatientAccessCallbackInner() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const deniedError = searchParams.get("error");

  const [session, setSession] = useState<SmartSession | null>(null);
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [claims, setClaims] = useState<ClaimBundle | null>(null);
  const [status, setStatus] = useState<string>("Exchanging authorization code…");
  const [error, setError] = useState<string | null>(null);
  const [introspection, setIntrospection] = useState<Record<string, unknown> | null>(null);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    if (deniedError || !code || !state) return;

    let cancelled = false;
    (async () => {
      try {
        const origin = window.location.origin;
        const updated = await exchangeCodeForToken({ code, state, redirectUri: `${origin}/patient-access/callback` });
        if (cancelled) return;
        setSession(updated);
        setStatus("Fetching patient record…");

        const patientData = await fhirGet(updated.iss, updated.accessToken, `Patient/${updated.patient}`);
        if (cancelled) return;
        setPatient(patientData);
        setStatus("Fetching prior-authorization history…");

        const claimData = await fhirGet(updated.iss, updated.accessToken, `Claim?patient=${updated.patient}`);
        if (cancelled) return;
        setClaims(claimData);
        setStatus("Done");
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Authorization failed");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, state, deniedError]);

  async function doIntrospect() {
    const s = loadSession();
    if (!s?.accessToken) return;
    const res = await fetch("/api/oauth/introspect", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: s.accessToken }),
    });
    setIntrospection(await res.json());
  }

  async function doRefresh() {
    setStatus("Refreshing access token…");
    const updated = await refreshAccessToken();
    setSession(updated);
    setStatus("Refreshed - new access token issued");
    setIntrospection(null);
  }

  async function doRevoke() {
    const s = loadSession();
    if (!s?.accessToken) return;
    await fetch("/api/oauth/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: s.accessToken }),
    });
    setRevoked(true);
    // Prove revocation actually took effect immediately, not just accepted the call.
    try {
      await fhirGet(s.iss, s.accessToken, `Patient/${s.patient}`);
      setStatus("Unexpected: read still succeeded after revocation");
    } catch {
      setStatus("Confirmed: token no longer works after revocation");
    }
  }

  if (deniedError) {
    return (
      <Centered>
        <p className="text-[#5B6B84]">Access was denied.</p>
        <Link href="/patient-access" className="text-[#2153A5] font-semibold text-sm">Try again</Link>
      </Centered>
    );
  }

  if (!code || !state) {
    return (
      <Centered>
        <p className="text-[#5B6B84]">No authorization response present.</p>
        <Link href="/patient-access" className="text-[#2153A5] font-semibold text-sm">Start the demo</Link>
      </Centered>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F9FC] text-[#26364D]">
      <div className="bg-[#3B4D69] px-6 md:px-10 py-3">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <span className="inline-block w-4 h-[3px] bg-[#F8C92B]" />
          <span className="text-xs uppercase tracking-wide text-[#F8C92B] font-bold">Agadia Hub Services</span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto space-y-6 p-6 md:p-10">
        <h1 className="text-2xl font-bold">Patient Access - authorized session</h1>
        <p className="text-sm text-[#5B6B84]">{status}</p>
        {error && <p className="text-sm text-red-700">{error}</p>}

        {patient && (
          <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-1 text-sm">
            <h2 className="font-semibold text-[#26364D]">Patient (US Core profile)</h2>
            <p>{patient.name?.[0]?.given?.join(" ")} {patient.name?.[0]?.family}, DOB {patient.birthDate}</p>
          </section>
        )}

        {claims && (
          <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-1 text-sm">
            <h2 className="font-semibold text-[#26364D]">Prior authorization history ({claims.total ?? 0})</h2>
            {(claims.entry || []).map((e, i) => (
              <pre key={i} className="text-xs bg-[#F1F4F9] border border-[#E1E7EF] rounded-lg p-3 overflow-x-auto">
                {JSON.stringify(e.resource, null, 2)}
              </pre>
            ))}
            {!claims.entry?.length && <p className="text-[#8494AC]">No prior authorizations submitted yet for this patient.</p>}
          </section>
        )}

        {session?.accessToken && (
          <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3 text-sm">
            <h2 className="font-semibold text-[#26364D]">Token lifecycle demo</h2>
            <div className="flex flex-wrap gap-3">
              <button onClick={doIntrospect} className="bg-[#EDF1F6] hover:bg-[#E1E7EF] transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]">
                Introspect current token
              </button>
              <button
                onClick={doRefresh}
                disabled={!session.refreshToken}
                className="bg-[#EDF1F6] hover:bg-[#E1E7EF] disabled:opacity-40 transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]"
              >
                Refresh access token
              </button>
              <button onClick={doRevoke} disabled={revoked} className="bg-[#EDF1F6] hover:bg-[#E1E7EF] disabled:opacity-40 transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]">
                Revoke access
              </button>
            </div>
            {introspection && (
              <pre className="text-xs bg-[#F1F4F9] border border-[#E1E7EF] rounded-lg p-3 overflow-x-auto">
                {JSON.stringify(introspection, null, 2)}
              </pre>
            )}
          </section>
        )}

        <Link href="/" className="inline-block text-sm text-[#2153A5] font-semibold">← Back to overview</Link>
      </div>
    </main>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F7F9FC] text-[#26364D] flex flex-col items-center justify-center gap-3 p-6 text-center">
      {children}
    </main>
  );
}

export default function PatientAccessCallback() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-[#F7F9FC] text-[#26364D]">
          Loading…
        </main>
      }
    >
      <PatientAccessCallbackInner />
    </Suspense>
  );
}
