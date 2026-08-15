import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#F7F9FC] text-[#26364D]">
      <div className="bg-[#3B4D69] px-6 md:px-10 py-3">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <span className="inline-block w-4 h-[3px] bg-[#F8C92B]" />
          <span className="text-xs uppercase tracking-wide text-[#F8C92B] font-bold">
            Agadia Hub Services
          </span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto space-y-8 p-6 md:p-10">
        <header className="space-y-2">
          <p className="text-sm uppercase tracking-wide text-[#5B6B84] font-bold">
            Prototype
          </p>
          <h1 className="text-3xl font-bold text-[#26364D]">
            Real-Time Prior Authorization: FHIR API + SMART on FHIR App
          </h1>
          <p className="text-[#5B6B84]">
            I built this as a working end-to-end demo of the two CMS-0057-F-aligned pieces of
            the new specialty patient-access vertical: a Da Vinci PAS-style Prior Authorization
            API, and a SMART on FHIR app providers can launch to check requirements and
            submit a request against it in real time.
          </p>
        </header>

        <section className="grid md:grid-cols-2 gap-4">
          <div className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-[#26364D]">1. Prior Authorization API (Da Vinci PAS-style)</h2>
            <p className="text-sm text-[#5B6B84]">
              I built this as a FHIR-shaped REST API implementing the core PAS operations peer
              systems (EHRs, other payers, pharmacy hubs) would call. I gated it with a peer
              credential - see the API reference in the README.
            </p>
            <ul className="text-xs font-mono space-y-1 text-[#5B6B84] bg-[#F1F4F9] border border-[#E1E7EF] rounded-lg p-3">
              <li>GET /api/fhir/metadata</li>
              <li>POST /api/fhir/Claim/$submit</li>
              <li>GET /api/fhir/Claim/:id</li>
              <li>POST /api/fhir/Claim/:id/$resolve</li>
              <li>POST /api/cds-services/order-select</li>
            </ul>
            <Link
              href="/api/fhir/metadata"
              className="inline-block bg-[#EDF1F6] hover:bg-[#E1E7EF] transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]"
            >
              View live CapabilityStatement
            </Link>
          </div>

          <div className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-[#26364D]">2. Provider App (SMART on FHIR)</h2>
            <p className="text-sm text-[#5B6B84]">
              I built this to launch with patient context, run a Coverage Requirements
              Discovery (CRD) check, fill out a DTR-style questionnaire, and submit the PA to
              the API on the left - this is the actual app screen providers would use.
            </p>
            <div className="flex gap-3">
              <Link
                href="/dashboard"
                className="bg-[#F8C92B] hover:bg-[#e0b21c] transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]"
              >
                Open the Provider App
              </Link>
              <Link
                href="/launch"
                className="bg-[#EDF1F6] hover:bg-[#E1E7EF] transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]"
              >
                Launch via SMART sandbox
              </Link>
            </div>
            <p className="text-xs text-[#8494AC]">
              I built &ldquo;Open the Provider App&rdquo; to go straight to the working app with a
              demo patient, and &ldquo;Launch via SMART sandbox&rdquo; to run the real SMART on
              FHIR OAuth2 launch flow against a public FHIR sandbox first, then land on the same app.
            </p>
          </div>
        </section>

        <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-[#26364D]">3. Patient Access API (g(10)-aligned)</h2>
          <p className="text-sm text-[#5B6B84]">
            I built this as a separate SMART on FHIR OAuth2 surface, aligned with the technical
            requirements of ONC &sect; 170.315(g)(10): granular scopes, refresh tokens, token
            introspection/revocation, a US Core-profiled Patient read, and a Bulk Data
            <code className="mx-1">$export</code> for population services.
          </p>
          <div className="flex gap-3">
            <Link
              href="/patient-access"
              className="bg-[#EDF1F6] hover:bg-[#E1E7EF] transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]"
            >
              Try the Patient Access demo
            </Link>
            <Link
              href="/.well-known/smart-configuration"
              className="bg-[#EDF1F6] hover:bg-[#E1E7EF] transition rounded-lg px-4 py-2 text-sm font-semibold text-[#26364D]"
            >
              View discovery document
            </Link>
          </div>
          <p className="text-xs text-[#8494AC]">
            I built this to align with g(10)&rsquo;s technical requirements as a prototype.
            I&rsquo;d pursue formal ONC certification - accredited third-party testing - as a
            next step if this moves forward. See the README for exactly what I covered.
          </p>
        </section>

        <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-2 text-sm text-[#5B6B84]">
          <h2 className="font-semibold text-[#26364D]">What this maps to</h2>
          <p>
            <span className="text-[#2153A5] font-semibold">CMS-0057-F</span> requires impacted payers to expose a
            real-time Prior Authorization API (built on the Da Vinci PAS implementation guide),
            shorten decision timeframes, and provide specific denial reasons. I built the Coverage
            Requirements Discovery (CRD) and Documentation Templates and Rules (DTR) pieces as
            companion Da Vinci Burden Reduction specs that let a provider&rsquo;s EHR check PA
            requirements and auto-populate the request at the point of ordering - I wired up a
            focused version of that full loop for this prototype. I built the Patient Access API
            above as a separate, additional piece aligned with <span className="text-[#2153A5] font-semibold">ONC &sect; 170.315(g)(10)</span>,
            the EHR-certification standard for patient- and population-level FHIR access.
          </p>
        </section>
      </div>
    </main>
  );
}
