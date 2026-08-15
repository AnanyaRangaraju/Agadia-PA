# Agadia Hub Services - Prior Authorization Prototype

I built this as a working, end-to-end prototype covering three pieces of the new specialty
patient-access vertical:

1. **A Da Vinci PAS-style Prior Authorization API** - the FHIR-shaped, real-time
   prior-auth API that CMS-0057-F requires impacted payers to expose, so a provider
   system or another peer system (EHR, pharmacy hub, another payer) can submit a
   request and get a decision back immediately instead of by fax/phone. I gated peer
   callers with a shared credential, as a stand-in for OAuth2 client-credentials.
2. **A SMART on FHIR provider app** - I built this to launch with patient context, run a
   Coverage Requirements Discovery (CRD) check, fill a Documentation Templates &
   Rules (DTR)-style questionnaire, and submit a spec-shaped request to the API
   above, acting as a peer client of it.
3. **A Patient Access API, aligned with ONC § 170.315(g)(10)** - a separate
   SMART on FHIR OAuth2 surface I built with its own authorization server (distinct from
   the peer-key auth in #1), covering the technical requirements g(10) checks for: granular
   scopes, PKCE, refresh tokens, token introspection/revocation, a US Core-profiled `Patient`
   read, and a Bulk Data Access `$export` for population services. See
   "§ 170.315(g)(10) alignment" below for exactly what I covered.

I made everything self-contained (Next.js App Router, TypeScript, Tailwind) - the API
routes and the frontend deploy together as one Vercel project.

## What I built as real vs. what I simplified (know this before you present it)

- I followed the real Da Vinci PAS / CDS Hooks specs for the FHIR resources, operation
  names (`$submit`, `$inquire`), and CapabilityStatement shape. `$submit` accepts a genuine
  spec-shaped `Parameters` → `Bundle` (Claim + Patient + QuestionnaireResponse)
  payload, which is what the SMART app actually sends.
- I gated peer calls to the PAS API behind a credential (`x-agadia-peer-key` header or
  `Authorization: Bearer <key>`), to demonstrate the "peer connection" security
  model. I used a shared-secret stand-in for full OAuth2 client-credentials, which
  is what I'd use in a production PAS server.
- I built the adjudication logic as a simple rules engine (in `lib/store.ts`) rather than a
  full clinical review system, so the demo shows all three outcomes
  (approved / pended / denied) predictably. I made pended requests manually
  "resolvable" (simulating a pharmacist completing review) from the dashboard, so I could
  demonstrate the full lifecycle completing, not stopping partway.
- I set prior-auth records to persist to Redis (via a Vercel/Upstash Storage integration) when
  one is configured, and fall back to an in-memory store for local dev without any
  storage set up. **This matters:** Vercel serverless functions don't reliably keep
  in-memory state between requests, so I recommend configuring Redis on a live deployment
  before demoing - see "Enabling persistent storage" below, which takes about 2 minutes in
  the Vercel dashboard.
- I built the SMART launch flow as a real, spec-compliant OAuth2 + PKCE SMART App Launch
  against the public SMART Health IT sandbox (`https://launch.smarthealthit.org`).
  I also added **"Skip to demo mode"** on the home page as a fallback if that sandbox is
  slow or unreachable during a demo - it runs the exact same PA workflow against a mock
  patient with zero external dependency.
- I built the Patient Access API's authorization server (`/api/oauth/*`) as a real,
  from-scratch OAuth2 + PKCE implementation - I genuinely enforce the authorization code, PKCE
  challenge/verifier check, access tokens, refresh tokens, introspection, and
  revocation (see "§ 170.315(g)(10) alignment" below), so none of it is a mocked response.
  I did simplify one piece: patient login. The consent screen auto-approves for a single
  demo patient rather than a real identity-proofed login, which I scoped out of this
  prototype intentionally.

## Local development

```bash
npm install
npm run dev
```

Visit `http://localhost:3000`. I set this up so no storage or env vars are needed locally -
it uses the in-memory fallback automatically.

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
   (Vercel auto-detects Next.js) and click **Deploy**. I designed this so no environment
   variables are required to get it running - everything works out of the box (it falls back
   to in-memory storage until you add Redis - see below).
4. You'll get a URL like `https://agadia-pas-demo.vercel.app`. That's it - I deployed both
   the API and the SMART app together at that URL.

**Important:** I built the SMART launch flow (`/launch` → `/callback`) to use
`window.location.origin` for the redirect URI, so it automatically works
correctly on whatever Vercel URL you get - no config needed for that either.

### Enabling persistent storage (recommended before a live demo)

1. In the Vercel dashboard, open your project → **Storage** tab → **Create Database**
   → choose a Redis option (Upstash, via the Marketplace) → follow the prompts.
2. Vercel automatically injects the right environment variables into your project
   (`KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`
   - I built this app to read either naming).
3. Redeploy (Vercel usually triggers this automatically after linking storage).
   That's it - I built `lib/store.ts` to detect the env vars and switch from in-memory to
   Redis automatically, with no code changes needed on your part.

### Setting a real peer API key (optional, recommended before sharing the URL widely)

I set up both the server and the SMART app to use a baked-in demo key
(`agadia-demo-peer-key-2026`) by default, so everything works out of the box. To use your own:

1. In Vercel → Project → Settings → Environment Variables, add:
   - `PEER_API_KEY` = your chosen secret (server-side check)
   - `NEXT_PUBLIC_PEER_API_KEY` = the same value (so the SMART app sends it)
2. Redeploy.

## Demo script (for showing Ajit)

1. Open the deployed URL. Walk through the three pieces on the landing page.
2. Click **"Launch via SMART sandbox"** to go through a real SMART App
   Launch (patient picker on the SMART Health IT sandbox), landing on the
   provider dashboard with real FHIR patient context pulled live from the sandbox.
   - If you'd rather run this without depending on the external sandbox live, click
     **"Skip to demo mode"** instead - the identical workflow, with a mock patient.
3. Click **"Run CRD Check"** to show the Coverage Requirements Discovery card
   that would fire automatically in a real EHR at order time.
4. Review or edit the DTR questionnaire (I pre-filled it with a realistic biologic PA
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
   FHIR CapabilityStatement (point out the `security` block describing the peer-auth
   requirement), and hit `/api/fhir/Claim/$submit` from curl/Postman without
   a key to show it correctly rejecting the call - then with the key to show it
   succeeding. This demonstrates the "peer connection" security model concretely.
8. For the g(10) conversation specifically: open `/patient-access`, click
   **"Authorize the demo patient app"**, approve on the consent screen, and you'll
   land back with a real US Core `Patient` resource and the patient's PA history
   pulled through tokens I actually issued. Click **"Introspect current token"** to show
   the token is real and server-validated, then **"Revoke access"** to show it stops
   working immediately afterward - that's the specific behavior g(10) requires.

## § 170.315(g)(10) alignment

Ajit asked whether this needs to be "g(10) compliant." I want to be precise about two
things that are both true at once:

1. **§ 170.315(g)(10)** is an **ONC certification criterion for EHR software** ("Standardized
   API for patient and population services") - it's what EHR vendors (Epic, Cerner, etc.) get
   certified against so their systems can expose patient data to apps. For a real production
   version of piece #1/#2 above, I'd target **CMS-0057-F** (Da Vinci PAS) as the applicable
   standard for a payer prior-authorization API.
2. Formal g(10) **certification** means passing ONC's accredited third-party testing (via the
   Inferno test kit, through an ONC-Authorized Certification Body). I'm treating that as a
   separate accreditation process I'd pursue as a later, dedicated milestone.

Given that, I built an additional **Patient Access API** (`/patient-access`,
`/api/oauth/*`, `/api/fhir/Patient`, `/api/fhir/Claim` search, `/api/fhir/$export`)
aligned with what g(10) actually checks for, so I can honestly present it as "built to the
standard" while being upfront about what certification would still require.

**What I covered:**

- SMART App Launch discovery at `/.well-known/smart-configuration` (and under `/api/fhir/`)
- Authorization code + PKCE (S256) for standalone patient launch, real granular SMART scopes
  (e.g. `patient/Patient.read`, `patient/Claim.read`)
- A `Patient` read shaped to the US Core Patient profile (`meta.profile`, required identifier/
  name/gender/birthDate elements)
- Refresh tokens valid 90 days (g(10) requires at least 3 months), with rotation on use
- RFC 7662 token introspection (`/api/oauth/introspect`) and RFC 7009 revocation
  (`/api/oauth/revoke`), effective immediately (g(10) requires revocation within 1 hour)
- SMART Backend Services (`client_credentials` grant) plus a Bulk Data Access `$export` /
  status-polling / NDJSON-file flow for population services

**What I'd add next, to be upfront about scope:**

- Formal ONC certification - I'd pursue accredited third-party testing as a follow-on step
- I scoped this to `Patient` and `Claim`; I'd expand into the full US Core resource catalog
  (Condition, MedicationRequest, Observation, etc.) for a production version
- I built patient login as a single auto-approved demo patient; I'd build real
  identity-proofed authentication for production
- I built the Bulk Data export to always return the same two files; I'd add `_type`
  filtering, `_since`, and support for genuinely large exports for production

## API reference

### Prior Authorization API (peer-key auth)

Send the credential as `Authorization: Bearer <key>` or `x-agadia-peer-key: <key>` (demo key:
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

### Patient Access API (SMART OAuth2 auth, g(10)-aligned)

| Method | Path | Purpose | Auth required |
|---|---|---|---|
| GET | `/.well-known/smart-configuration` | SMART discovery document | No |
| GET | `/api/oauth/authorize` | Authorization endpoint (standalone patient launch, PKCE) | No |
| POST | `/api/oauth/token` | Token endpoint - `authorization_code`, `refresh_token`, `client_credentials` | No |
| POST | `/api/oauth/introspect` | RFC 7662 token introspection | No |
| POST | `/api/oauth/revoke` | RFC 7009 token revocation | No |
| GET | `/api/fhir/Patient/:id` | US Core Patient read | Yes (`patient/Patient.read`) |
| GET | `/api/fhir/Claim?patient=:id` | Patient's own PA history | Yes (`patient/Claim.read`) |
| GET | `/api/fhir/$export` | Bulk Data export kick-off (population services) | Yes (`system/*.rs`, backend client) |
| GET | `/api/fhir/bulk-status/:jobId` | Export job status / manifest | No |
| GET | `/api/fhir/bulk-files/:filename` | NDJSON export file download | Yes (`system/*.rs`) |

Demo backend client credentials for Bulk Data: `agadia-demo-backend-client` /
`agadia-demo-backend-secret-2026` (override with `BACKEND_CLIENT_SECRET` in Vercel).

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

I built the same endpoint to also accept a genuine Da Vinci PAS `Parameters`/`Bundle` payload
(what the SMART app actually sends) - see `lib/pasBundle.ts` for the exact shape.

## Where this sits relative to CMS-0057-F

- **Prior Authorization API** (Da Vinci PAS) → I built `Claim/$submit`, `Claim/:id`, and
  `Claim/:id/$resolve` here. Required capability: real-time or bounded (72hr urgent
  / 7-day standard) decisions, specific denial reasons - I reflected both in the mock
  adjudication logic.
- **Coverage Requirements Discovery (CRD)** and **Documentation Templates & Rules
  (DTR)** → I built the CDS Hooks endpoint and the questionnaire in the SMART app to cover
  these. They aren't themselves mandated by CMS-0057-F, but they're the companion Da Vinci
  specs that make the provider-side workflow actually usable, and what I'd expect a SMART on
  FHIR PA app to implement.
- **Provider Access API / Payer-to-Payer API** (member data portability between
  payer systems) are the other two CMS-0057-F-mandated APIs. I focused this build on the PA
  workflow per your priority call, and I'd build these next following the same pattern.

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
  CMS-0057-F-mandated pieces, following the same pattern I established here.
- Pursue formal § 170.315(g)(10) certification, if that turns out to be the right target
  (it applies to EHR modules, not payer APIs like this one, so I'd confirm that first): run the
  [Inferno g(10) test kit](https://fhir.healthit.gov/test-kits/onc-certification-g10/)
  against a hardened version of the Patient Access API I built here, expand US Core coverage
  beyond Patient/Claim, replace the demo login with real identity-proofed authentication,
  and go through an ONC-Authorized Certification Body for accredited testing.
