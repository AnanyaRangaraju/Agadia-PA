# Agadia Hub Services - Prior Authorization Prototype

A working, end-to-end prototype demonstrating the two pieces of the new specialty
patient-access vertical:

1. **A Da Vinci PAS-style Prior Authorization API** - the FHIR-shaped, real-time
   prior-auth API that CMS-0057-F requires impacted payers to expose, so a provider
   system or another peer system (EHR, pharmacy hub, another payer) can submit a
   request and get a decision back immediately instead of by fax/phone. Peer callers
   authenticate with a shared credential (stand-in for OAuth2 client-credentials).
2. **A SMART on FHIR provider app** - launches with patient context, runs a
   Coverage Requirements Discovery (CRD) check, fills a Documentation Templates &
   Rules (DTR)-style questionnaire, and submits a spec-shaped request to the API
   above, acting as a peer client of it.

Everything is self-contained (Next.js App Router, TypeScript, Tailwind) - the API
routes and the frontend deploy together as one Vercel project.

## What's real vs. simplified (know this before you present it)

- The FHIR resources, operation names (`$submit`, `$inquire`), and CapabilityStatement
  shape follow the real Da Vinci PAS / CDS Hooks specs. `$submit` accepts a genuine
  spec-shaped `Parameters` → `Bundle` (Claim + Patient + QuestionnaireResponse)
  payload, which is what the SMART app actually sends.
- Peer calls to the PAS API require a credential (`x-agadia-peer-key` header or
  `Authorization: Bearer <key>`) - demonstrating the "peer connection" security
  model. This is a shared-secret stand-in for full OAuth2 client-credentials, which
  is what a production PAS server would use.
- The adjudication logic is a simple rules engine (in `lib/store.ts`), not a real
  clinical review system - it's there to make the demo show all three outcomes
  (approved / pended / denied) predictably. Pended requests can be manually
  "resolved" (simulating a pharmacist completing review) from the dashboard, so the
  full lifecycle is demonstrable, not just a dead end.
- Prior-auth records persist to Redis (via a Vercel/Upstash Storage integration) when
  one is configured, and fall back to an in-memory store for local dev without any
  storage set up. **This matters:** Vercel serverless functions don't reliably keep
  in-memory state between requests, so without Redis configured on a live deployment,
  a status check right after a submit could occasionally 404. See "Enabling
  persistent storage" below - it takes about 2 minutes in the Vercel dashboard.
- The SMART launch flow is a real, spec-compliant OAuth2 + PKCE SMART App Launch
  against the public SMART Health IT sandbox (`https://launch.smarthealthit.org`).
  If that sandbox is slow/unreachable during your demo, use **"Skip to demo mode"**
  on the home page - it runs the exact same PA workflow against a mock patient with
  zero external dependency.

## Local development

```bash
npm install
npm run dev
```

Visit `http://localhost:3000`. No storage or env vars needed locally - it uses the
in-memory fallback automatically.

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
   are required to get it running - everything works out of the box (falls back
   to in-memory storage until you add Redis - see below).
4. You'll get a URL like `https://agadia-pas-demo.vercel.app`. That's it - both
   the API and the SMART app are live at that URL.

**Important:** the SMART launch flow (`/launch` → `/callback`) uses
`window.location.origin` to build the redirect URI, so it automatically works
correctly on whatever Vercel URL you get - no config needed for that either.

### Enabling persistent storage (recommended before a live demo)

1. In the Vercel dashboard, open your project → **Storage** tab → **Create Database**
   → choose a Redis option (Upstash, via the Marketplace) → follow the prompts.
2. Vercel automatically injects the right environment variables into your project
   (`KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`
   - this app reads either naming).
3. Redeploy (Vercel usually triggers this automatically after linking storage).
   That's it - no code changes needed, `lib/store.ts` detects the env vars and
   switches from in-memory to Redis automatically.

### Setting a real peer API key (optional, recommended before sharing the URL widely)

By default both the server and the SMART app use a baked-in demo key
(`agadia-demo-peer-key-2026`) so everything works out of the box. To use your own:

1. In Vercel → Project → Settings → Environment Variables, add:
   - `PEER_API_KEY` = your chosen secret (server-side check)
   - `NEXT_PUBLIC_PEER_API_KEY` = the same value (so the SMART app sends it)
2. Redeploy.

## Demo script (for showing Ajit)

1. Open the deployed URL. Explain the two pieces on the landing page.
2. Click **"Launch via SMART sandbox"** → you'll go through a real SMART App
   Launch (patient picker on the SMART Health IT sandbox) → lands on the
   provider dashboard with real FHIR patient context pulled live from the sandbox.
   - If you'd rather not depend on the external sandbox live, click
     **"Skip to demo mode"** instead - identical workflow, mock patient.
3. Click **"Run CRD Check"** - shows the Coverage Requirements Discovery card
   that would fire automatically in a real EHR at order time.
4. Review/edit the DTR questionnaire (pre-filled with a realistic biologic PA
   scenario) and click **Submit Prior Authorization Request**.
5. Show the real-time decision (approved), then optionally:
   - Change "Step therapy tried & failed" and "Prior therapy documented" to **No**
     and resubmit to show the automatic denial path with a specific denial reason
     (a CMS-0057-F requirement) and the peer-to-peer review note.
   - Shorten the clinical rationale to show a **pended** result, then click
     **"Resolve → Approved"** or **"Resolve → Denied"** on the result card to show
     the full lifecycle completing, as a clinical reviewer would.
6. Scroll to **Recent Prior Authorization Submissions** to show multiple
   requests processed in real time.
7. Optionally, open `/api/fhir/metadata` in a new tab to show the underlying
   FHIR CapabilityStatement (note the `security` block describing the peer-auth
   requirement), and hit `/api/fhir/Claim/$submit` from curl/Postman **without**
   a key to show it correctly rejects the call - then with the key to show it
   succeeding. Demonstrates the "peer connection" security model concretely.

## API reference

All `/api/fhir/*` endpoints require peer authentication: send the credential as
`Authorization: Bearer <key>` or `x-agadia-peer-key: <key>` (demo key:
`agadia-demo-peer-key-2026`, unless you've set your own - see above).

| Method | Path | Purpose | Auth required |
|---|---|---|---|
| GET | `/api/fhir/metadata` | FHIR CapabilityStatement | No |
| POST | `/api/fhir/Claim/$submit` | Submit a prior authorization request, get a decision | Yes |
| GET | `/api/fhir/Claim/:id` | Look up a prior authorization's current status ($inquire) | Yes |
| POST | `/api/fhir/Claim/:id/$resolve` | Manually resolve a pended request (demo-only extension) | Yes |
| POST | `/api/cds-services/order-select` | CRD-style check for whether an order needs a PA | No |
| GET | `/api/cds-services` | CDS Hooks discovery document | No |
| GET | `/api/pas/list` | Recent submissions (for the dashboard table) | No |

### Example: submit a request (simple flat body - also accepted for quick testing)

```bash
curl -X POST https://<your-app>.vercel.app/api/fhir/Claim/\$submit \
  -H "Content-Type: application/json" \
  -H "x-agadia-peer-key: agadia-demo-peer-key-2026" \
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

The same endpoint also accepts a genuine Da Vinci PAS `Parameters`/`Bundle` payload
(what the SMART app actually sends) - see `lib/pasBundle.ts` for the exact shape.

## Where this sits relative to CMS-0057-F

- **Prior Authorization API** (Da Vinci PAS) → `Claim/$submit`, `Claim/:id`, and
  `Claim/:id/$resolve` here. Required capability: real-time or bounded (72hr urgent
  / 7-day standard) decisions, specific denial reasons - both reflected in the mock
  adjudication logic.
- **Coverage Requirements Discovery (CRD)** and **Documentation Templates & Rules
  (DTR)** → the CDS Hooks endpoint and the questionnaire in the SMART app. These
  aren't themselves mandated by CMS-0057-F but are the companion Da Vinci specs
  that make the provider-side workflow actually usable, and are what a SMART on
  FHIR PA app is expected to implement.
- **Provider Access API / Payer-to-Payer API** (member data portability between
  payer systems) are the other two CMS-0057-F-mandated APIs and are **not** built
  here - this prototype focused on the PA workflow per your priority call.

## Next steps if this gets a green light

- Replace the shared-secret peer key with real OAuth2 client-credentials (a token
  endpoint issuing short-lived JWTs per registered peer system).
- Move from a single Redis store to a real relational database (Postgres via Neon
  or Vercel Postgres) once the data model needs more than key-value lookups.
- Expand the `$submit` Bundle handling to cover Coverage, Practitioner, and
  supporting Observation/DocumentReference resources per the full PAS profile.
- Register a real client with an EHR sandbox (Epic/Cerner sandbox) instead of the
  generic SMART Health IT sandbox, to demo an actual EHR-launched flow.
- Build out the Provider Access and Payer-to-Payer APIs as the other two
  CMS-0057-F-mandated pieces, following the same pattern established here.
