"use client";

import Link from "next/link";
import { useState } from "react";
import { buildAuthorizeUrl } from "@/lib/smart";
import { DEMO_PATIENT_APP_CLIENT_ID } from "@/lib/peerKey";

// Entry point for the g(10)-aligned Patient Access API demo. This runs a
// real SMART App Launch (standalone patient launch, authorization code +
// PKCE) against our OWN authorization server at /api/oauth/*, not the
// external SMART Health IT sandbox used by the Provider App's SMART launch.
export default function PatientAccessPage() {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const origin = window.location.origin;
      const url = await buildAuthorizeUrl({
        iss: `${origin}/api/fhir`,
        clientId: DEMO_PATIENT_APP_CLIENT_ID,
        redirectUri: `${origin}/patient-access/callback`,
        scope: "patient/Patient.read patient/Claim.read launch/patient offline_access openid fhirUser",
      });
      window.location.href = url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start authorization");
      setStarting(false);
    }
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
        <header className="space-y-2">
          <p className="text-sm uppercase tracking-wide text-[#5B6B84] font-bold">Patient Access API</p>
          <h1 className="text-3xl font-bold text-[#26364D]">g(10)-aligned Patient Access demo</h1>
          <p className="text-[#5B6B84]">
            I built this to run a real SMART App Launch (authorization code + PKCE) against my
            own authorization server, aligned with the technical requirements of ONC §
            170.315(g)(10): granular scopes, refresh tokens, token introspection, and
            revocation. I mapped the exact requirements this satisfies below.
          </p>
        </header>

        <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-4">
          <button
            onClick={start}
            disabled={starting}
            className="bg-[#F8C92B] hover:bg-[#e0b21c] disabled:opacity-50 transition rounded-lg px-5 py-2.5 text-sm font-semibold text-[#26364D]"
          >
            {starting ? "Starting…" : "Authorize the demo patient app"}
          </button>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <p className="text-xs text-[#8494AC]">
            I built this so you&apos;ll land on a consent screen for the demo patient (Jordan
            Alvarez), approve access, and come back here with real tokens my server actually
            issued.
          </p>
        </section>

        <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-2 text-sm text-[#5B6B84]">
          <h2 className="font-semibold text-[#26364D]">What I built this to satisfy technically</h2>
          <ul className="list-disc list-inside space-y-1">
            <li>SMART App Launch discovery at <code>/.well-known/smart-configuration</code></li>
            <li>Authorization code + PKCE (S256), granular SMART scopes (e.g. <code>patient/Patient.read</code>)</li>
            <li>US Core-profiled <code>Patient</code> resource on read</li>
            <li>Refresh tokens (valid 90 days, exceeding g(10)&apos;s 3-month minimum)</li>
            <li>RFC 7662 token introspection and RFC 7009 revocation, effective immediately</li>
            <li>SMART Backend Services (<code>client_credentials</code>) + Bulk Data Access <code>$export</code> for population services</li>
          </ul>
          <p className="pt-2">
            I scoped this prototype to Patient and Claim resources, aligned with g(10)&apos;s
            technical requirements. I&apos;d pursue formal ONC certification - accredited
            third-party testing - as a next step if this moves forward. See the README for the
            exact scope I covered.
          </p>
        </section>

        <Link href="/" className="inline-block text-sm text-[#2153A5] font-semibold">
          ← Back to overview
        </Link>
      </div>
    </main>
  );
}
