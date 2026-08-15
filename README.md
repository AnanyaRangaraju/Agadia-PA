# Agadia Hub Services: Prior Authorization Prototype

**A real-time Prior Authorization API, a SMART on FHIR provider app, and a g(10)-aligned Patient Access API, built end-to-end and deployed live.**

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript) ![FHIR](https://img.shields.io/badge/FHIR-R4-e83e8c) ![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?logo=vercel) ![Status](https://img.shields.io/badge/status-prototype-yellow)

**Live demo:** [agadia-pa.vercel.app](https://agadia-pa.vercel.app)

---

## Table of contents

- [Overview](#overview)
- [Architecture](#architecture)
- [What's real vs. simplified](#whats-real-vs-simplified)
- [Demo script](#demo-script)
- [Regulatory alignment: CMS-0057-F](#regulatory-alignment-cms-0057-f)
- [Regulatory alignment: ONC § 170.315(g)(10)](#regulatory-alignment-onc--170315g10)
- [Roadmap](#roadmap)

---

## Overview

This prototype covers three pieces of the new specialty patient-access vertical:

| # | Piece | What it does |
|---|---|---|
| 1 | **Prior Authorization API** | A FHIR-shaped, Da Vinci PAS-style REST API. Peer systems (EHRs, other payers, pharmacy hubs) submit a prior-authorization request and get a real-time decision back, no fax, no phone queue. |
| 2 | **Provider App (SMART on FHIR)** | Launches with patient context, runs a Coverage Requirements Discovery (CRD) check, fills a Documentation Templates & Rules (DTR) questionnaire, and submits the request to the API above. |
| 3 | **Patient Access API (g(10)-aligned)** | A separate SMART on FHIR OAuth2 surface covering the technical requirements of ONC § 170.315(g)(10): granular scopes, refresh tokens, token introspection/revocation, a US Core-profiled `Patient` read, and a Bulk Data `$export` for population services. |

The whole thing is a single Next.js project (App Router, TypeScript, Tailwind); the API routes and the frontend deploy together as one Vercel project, one URL.

## Architecture

```
                         ┌────────────────────────────┐
                         │   Provider App (SMART)      │
                         │   /dashboard  /launch        │
                         └──────────────┬───────────────┘
                                        │ peer-key auth
                                        ▼
   ┌─────────────────────┐   ┌──────────────────────────┐   ┌──────────────────────┐
   │  EHR / SMART sandbox │──▶│  Prior Authorization API  │──▶│  Redis / in-memory   │
   │  (launch context)    │   │  Da Vinci PAS ($submit,   │   │  store               │
   └─────────────────────┘   │  $inquire, $resolve)       │   └──────────────────────┘
                              └──────────────┬─────────────┘
                                             │ same underlying data
                                             ▼
                         ┌────────────────────────────┐
                         │  Patient Access API          │
                         │  SMART OAuth2 (g(10)-aligned) │
                         │  /patient-access              │
                         └────────────────────────────┘
```

A prior authorization submitted through the Provider App is retrievable moments later through the Patient Access API's own, separately-authorized token: the same record, reachable through two independently secured doors.

## What's real vs. simplified

| Area | Real | Simplified |
|---|---|---|
| FHIR resources & operations | `$submit`, `$inquire`, CapabilityStatement shape all follow the real Da Vinci PAS / CDS Hooks specs. `$submit` accepts a genuine `Parameters` → `Bundle` payload. | None |
| Peer authentication | Requests are gated by a credential (`x-agadia-peer-key` / `Authorization: Bearer`). | Shared-secret stand-in for full OAuth2 client-credentials, which a production PAS server would use. |
| Adjudication | Every decision routes through a real rules engine; pended cases resolve through a genuine second API call. | Rules are simple (three predictable outcomes) rather than a full clinical review system. |
| Persistence | Records persist to Redis when configured. | Falls back to in-memory storage without Redis for local development. |
| SMART App Launch (Provider App) | Real, spec-compliant OAuth2 + PKCE against the public SMART Health IT sandbox. | "Skip to demo mode" available if the external sandbox is slow, same workflow, mock patient. |
| Patient Access OAuth2 server | A genuine, from-scratch implementation: authorization code, PKCE, access/refresh tokens, introspection, and revocation are all actually enforced, not mocked. | Patient login auto-approves a single demo patient rather than a real identity-proofed login. |

## Demo script

1. Open the deployed URL, walk through the three pieces on the landing page.
2. **"Launch via SMART sandbox"**: a real SMART App Launch (patient picker on the SMART Health IT sandbox) leads to the provider dashboard with real FHIR patient context. ("Skip to demo mode" runs the identical workflow with a mock patient if the sandbox is slow.)
3. **"Run CRD Check"**: the Coverage Requirements Discovery card that would fire automatically in a real EHR at order time.
4. Review the DTR questionnaire (pre-filled with a realistic biologic PA scenario), then **Submit Prior Authorization Request**.
5. The real-time decision appears (approved). Optionally:
   - Flip "Step therapy tried & failed" and "Prior therapy documented" to **No**, then resubmit to show the automatic denial path, complete with a specific denial reason (a CMS-0057-F requirement).
   - Shorten the clinical rationale to trigger a **pended** result, then **"Resolve → Approved"** to show the full lifecycle completing.
6. **Recent Prior Authorization Submissions** shows multiple requests processed in real time.
7. **For the g(10) conversation specifically:** open `/patient-access`, then **"Authorize the demo patient app"**, approve on the consent screen, and land back with a real US Core `Patient` resource and the patient's PA history, pulled through actually-issued tokens. **"Introspect current token"** shows it's server-validated; **"Revoke access"** shows it stop working immediately afterward, the exact behavior g(10) requires.

## Regulatory alignment: CMS-0057-F

| Requirement | Where it's covered |
|---|---|
| Real-time Prior Authorization API | `Claim/$submit`, `Claim/:id`, `Claim/:id/$resolve`, real-time or bounded (72hr urgent / 7-day standard) decisions, reflected in the adjudication logic. |
| Specific denial reasons | Every denied decision returns a concrete reason and disposition, not a bare rejection. |
| Coverage Requirements Discovery (CRD) & Documentation Templates and Rules (DTR) | The CDS Hooks endpoint and DTR questionnaire in the SMART app: companion Da Vinci Burden Reduction specs, not themselves mandated by the rule but expected of a SMART on FHIR PA app. |
| Provider Access API / Payer-to-Payer API | Not built in this prototype; this build focused on the Prior Authorization workflow. See [Roadmap](#roadmap). |

## Regulatory alignment: ONC § 170.315(g)(10)

Two things are true at once here:

- **§ 170.315(g)(10)** is an ONC certification criterion for **EHR software** ("Standardized API for patient and population services"), the standard EHR vendors (Epic, Cerner, etc.) get certified against. A real production version of pieces #1/#2 above would target **CMS-0057-F** (Da Vinci PAS), the applicable standard for a payer prior-authorization API, not g(10).
- Formal g(10) **certification** means passing ONC's accredited third-party testing (the Inferno test kit, via an ONC-Authorized Certification Body), a dedicated accreditation process, tracked separately from this build.

With that distinction clear, the **Patient Access API** (`/patient-access`, `/api/oauth/*`, `/api/fhir/Patient`, `/api/fhir/Claim` search, `/api/fhir/$export`) is aligned with what g(10) actually checks for technically:

| g(10) requirement | Status |
|---|---|
| SMART App Launch discovery | ✅ Discovery document published |
| Authorization code + PKCE, granular scopes | ✅ S256 PKCE; scopes like `patient/Patient.read`, `patient/Claim.read` |
| US Core-profiled `Patient` resource | ✅ Required identifier/name/gender/birthDate present |
| Refresh tokens (≥ 3 months) | ✅ 90-day validity, with rotation on use |
| Token introspection (RFC 7662) | ✅ Implemented |
| Token revocation within 1 hour (RFC 7009) | ✅ Effective immediately |
| SMART Backend Services + Bulk Data `$export` | ✅ `client_credentials` grant, async export job, NDJSON output |
| Formal ONC certification | Planned follow-on: accredited third-party testing via Inferno |
| Full US Core resource catalog | Scoped to `Patient` and `Claim` for this prototype; Condition, MedicationRequest, Observation, etc. are natural next additions |
| Identity-proofed patient login | Single auto-approved demo patient for this prototype; real authentication is a next step |
| Bulk Data filtering (`_type`, `_since`) | Fixed two-file export for this prototype; filtering and larger exports are a next step |

## Roadmap

- Replace the shared-secret peer key with real OAuth2 client-credentials (short-lived JWTs per registered peer system).
- Move from Redis to a full relational database (Postgres via Neon or Vercel Postgres) once the data model outgrows key-value lookups.
- Expand `$submit` Bundle handling to cover Coverage, Practitioner, and supporting Observation/DocumentReference resources per the full PAS profile.
- Register a real client with an EHR sandbox (Epic/Cerner) for an actual EHR-launched flow.
- Build the Provider Access and Payer-to-Payer APIs, the other two CMS-0057-F-mandated pieces, following the pattern established here.
- Pursue formal § 170.315(g)(10) certification once confirmed as the right target: run the [Inferno g(10) test kit](https://fhir.healthit.gov/test-kits/onc-certification-g10/) against a hardened Patient Access API, expand US Core coverage beyond Patient/Claim, add real identity-proofed authentication, and go through an ONC-Authorized Certification Body.
