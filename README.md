# Agadia Hub Services — Prior Authorization Prototype

A working, end-to-end prototype demonstrating the two pieces of the new specialty
patient-access vertical:

1. **A Da Vinci PAS–style Prior Authorization API** — the FHIR-shaped, real-time
   prior-auth API that CMS-0057-F requires impacted payers to expose, so a provider
   system or another peer system (EHR, pharmacy hub, another payer) can submit a
   request and get a decision back immediately instead of by fax/phone.
2. **A SMART on FHIR provider app** — launches with patient context, runs a
   Coverage Requirements Discovery (CRD) check, fills a Documentation Templates &
   Rules (DTR)–style questionnaire, and submits the request to the API above.

Everything is self-contained (Next.js App Router, TypeScript, Tailwind) — the API
routes and the frontend deploy together as one Vercel project.

## What's real vs. simplified (know this before you present it)

- The FHIR resources, operation names (`$submit`, `$inquire`), and CapabilityStatement
  shape follow the real Da Vinci PAS / CDS Hooks specs.
- The adjudication logic is a simple rules engine (in `lib/store.ts`), not a real
  clinical review system — it's there to make the demo show all three outcomes
  (approved / pended / denied) predictably.
- The prior-auth records live in an in-memory store, so they reset whenever the
  server restarts / redeploys. Good enough for a live demo, not for production.
- The SMART launch flow is a real, spec-compliant OAuth2 + PKCE SMART App Launch
  against the public SMART Health IT sandbox (`https://launch.smarthealthit.org`).
  If that sandbox is slow/unreachable during your demo, use **"Skip to demo mode"**
  on the home page — it runs the exact same PA workflow against a mock patient with
  zero external dependency.

## Local development

```bash
npm install
npm run dev
```

Visit `http://localhost:3000`.

## Deploying to Vercel (you'll need your own GitHub + Vercel account)

1. Create a new empty GitHub repo (e.g. `agadia-pas-demo`).
2. From this project folder:
   ```bash
   git init   # already done for you
   git add -A
   git commit -m "Prior auth prototype: PAS API + SMART on FHIR app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/agadia-pas-demo.git
   git push -u origin main
   ```
3. Go to https://vercel.com/new, import that GitHub repo, keep all defaults
   (Vercel auto-detects Next.js) and click **Deploy**. No environment variables
   are required — everything works out of the box.
4. You'll get a URL like `https://agadia-pas-demo.vercel.app`. That's it — both
   the API and the SMART app are live at that URL.

**Important:** the SMART launch flow (`/launch` → `/callback`) uses
`window.location.origin` to build the redirect URI, so it automatically works
correctly on whatever Vercel URL you get — no config needed for that either.

## Demo script (for showing Ajit)

1. Open the deployed URL. Explain the two pieces on the landing page.
2. Click **"Launch via SMART sandbox"** → you'll go through a real SMART App
   Launch (patient picker on the SMART Health IT sandbox) → lands on the
   provider dashboard with real FHIR patient context pulled live from the sandbox.
   - If you'd rather not depend on the external sandbox live, click
     **"Skip to demo mode"** instead — identical workflow, mock patient.
3. Click **"Run CRD Check"** — shows the Coverage Requirements Discovery card
   that would fire automatically in a real EHR at order time.
4. Review/edit the DTR questionnaire (pre-filled with a realistic biologic PA
   scenario) and click **Submit Prior Authorization Request**.
5. Show the real-time decision (approved), then optionally change
   "Step therapy tried & failed" and "Prior therapy documented" to **No** and
   resubmit to show the automatic denial path with a specific denial reason
   (a CMS-0057-F requirement) and the peer-to-peer review note.
6. Scroll to **Recent Prior Authorization Submissions** to show multiple
   requests processed in real time.
7. Optionally, open `/api/fhir/metadata` in a new tab to show the underlying
   FHIR CapabilityStatement, and hit `/api/fhir/Claim/$submit` from curl/Postman
   to show it's a genuine callable API, not just UI.

## API reference

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/fhir/metadata` | FHIR CapabilityStatement |
| POST | `/api/fhir/Claim/$submit` | Submit a prior authorization request, get a decision |
| GET | `/api/fhir/Claim/:id` | Look up a prior authorization's current status ($inquire) |
| POST | `/api/cds-services/order-select` | CRD-style check for whether an order needs a PA |
| GET | `/api/cds-services` | CDS Hooks discovery document |
| GET | `/api/pas/list` | Recent submissions (for the dashboard table) |

### Example: submit a request

```bash
curl -X POST https://<your-app>.vercel.app/api/fhir/Claim/\$submit \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": "demo-patient-001",
    "patientName": "Jordan Alvarez",
    "practitionerName": "Dr. Priya Nair",
    "insurerName": "Demo Health Plan",
    "itemRequested": "Adalimumab",
    "ndcOrCpt": "J0135",
    "diagnosisCode": "M06.9",
    "diagnosisText": "Rheumatoid arthritis",
    "quantity": "2",
    "dtrAnswers": {
      "prior_therapy_documented": "yes",
      "step_therapy_tried_and_failed": "yes",
      "clinical_rationale": "Failed 12-week methotrexate trial with inadequate response."
    }
  }'
```

## Where this sits relative to CMS-0057-F

- **Prior Authorization API** (Da Vinci PAS) → `Claim/$submit` and `Claim/:id` here.
  Required capability: real-time or bounded (72hr urgent / 7-day standard) decisions,
  specific denial reasons — both reflected in the mock adjudication logic.
- **Coverage Requirements Discovery (CRD)** and **Documentation Templates & Rules
  (DTR)** → the CDS Hooks endpoint and the questionnaire in the SMART app. These
  aren't themselves mandated by CMS-0057-F but are the companion Da Vinci specs
  that make the provider-side workflow actually usable, and are what a SMART on
  FHIR PA app is expected to implement.
- **Provider Access API / Payer-to-Payer API** (member data portability between
  payer systems) are the other two CMS-0057-F–mandated APIs and are **not** built
  here — this prototype focused on the PA workflow per your priority call.

## Next steps if this gets a green light

- Swap the in-memory store for a real database (Postgres via Vercel Postgres/Neon
  is a fast path that stays on Vercel).
- Replace the simplified `$submit` payload with a full Da Vinci PAS `Bundle`
  (Claim + Patient + Coverage + supporting Observations/DocumentReferences).
- Add authentication/authorization on the API side (this prototype's API routes
  are open — fine for a demo, not for anything real).
- Register a real client with an EHR sandbox (Epic/Cerner sandbox) instead of the
  generic SMART Health IT sandbox, to demo an actual EHR-launched flow.
