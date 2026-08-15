import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="space-y-2">
          <p className="text-sm uppercase tracking-wide text-emerald-400 font-semibold">
            Prototype — Agadia Hub Services
          </p>
          <h1 className="text-3xl font-bold">
            Real-Time Prior Authorization: FHIR API + SMART on FHIR App
          </h1>
          <p className="text-slate-400">
            A working end-to-end demo of the two CMS-0057-F–aligned pieces of the new
            specialty patient-access vertical: a Da Vinci PAS–style Prior Authorization
            API, and a SMART on FHIR app providers can launch to check requirements and
            submit a request against it in real time.
          </p>
        </header>

        <section className="grid md:grid-cols-2 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">1. Prior Authorization API (Da Vinci PAS-style)</h2>
            <p className="text-sm text-slate-400">
              A FHIR-shaped REST API implementing the core PAS operations peer systems
              (EHRs, other payers, pharmacy hubs) would call. Requires a peer credential —
              see the API reference in the README.
            </p>
            <ul className="text-xs font-mono space-y-1 text-slate-400">
              <li>GET /api/fhir/metadata</li>
              <li>POST /api/fhir/Claim/$submit</li>
              <li>GET /api/fhir/Claim/:id</li>
              <li>POST /api/fhir/Claim/:id/$resolve</li>
              <li>POST /api/cds-services/order-select</li>
            </ul>
            <Link
              href="/api/fhir/metadata"
              className="inline-block bg-slate-800 hover:bg-slate-700 transition rounded-lg px-4 py-2 text-sm font-semibold"
            >
              View live CapabilityStatement
            </Link>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">2. Provider App (SMART on FHIR)</h2>
            <p className="text-sm text-slate-400">
              Launches with patient context, runs a Coverage Requirements Discovery (CRD)
              check, fills out a DTR-style questionnaire, and submits the PA to the API
              on the left — this is the actual app screen providers would use.
            </p>
            <div className="flex gap-3">
              <Link
                href="/dashboard"
                className="bg-emerald-600 hover:bg-emerald-500 transition rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Open the Provider App
              </Link>
              <Link
                href="/launch"
                className="bg-slate-800 hover:bg-slate-700 transition rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Launch via SMART sandbox
              </Link>
            </div>
            <p className="text-xs text-slate-500">
              &ldquo;Open the Provider App&rdquo; goes straight to the working app with a demo
              patient. &ldquo;Launch via SMART sandbox&rdquo; runs the real SMART on FHIR
              OAuth2 launch flow against a public FHIR sandbox first, then lands on the same app.
            </p>
          </div>
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2 text-sm text-slate-400">
          <h2 className="font-semibold text-slate-200">What this maps to</h2>
          <p>
            <span className="text-slate-200">CMS-0057-F</span> requires impacted payers to expose a
            real-time Prior Authorization API (built on the Da Vinci PAS implementation guide),
            shorten decision timeframes, and provide specific denial reasons. The Coverage
            Requirements Discovery (CRD) and Documentation Templates and Rules (DTR) pieces are
            companion Da Vinci Burden Reduction specs that let a provider&rsquo;s EHR check PA
            requirements and auto-populate the request at the point of ordering — this prototype
            wires up a simplified version of that full loop.
          </p>
        </section>
      </div>
    </main>
  );
}
