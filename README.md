# Agadia Hub Services: Prior Authorization Prototype

**A real-time Prior Authorization API, a SMART on FHIR provider app, and a g(10)-aligned Patient Access API, built end-to-end and deployed live.**

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript) ![FHIR](https://img.shields.io/badge/FHIR-R4-e83e8c) ![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?logo=vercel) ![Status](https://img.shields.io/badge/status-prototype-yellow)

**Live demo:** [agadia-pa.vercel.app](https://agadia-pa.vercel.app)

---

## Overview

| # | Piece | What it does |
|---|---|---|
| 1 | **Prior Authorization API** | FHIR-shaped, Da Vinci PAS-style REST API. Peer systems submit a PA request and get a real-time decision back. |
| 2 | **Provider App (SMART on FHIR)** | Launches with patient context, runs a CRD check, fills a DTR questionnaire, submits to the API above. |
| 3 | **Patient Access API (g(10)-aligned)** | Separate SMART OAuth2 surface: granular scopes, refresh tokens, introspection/revocation, US Core `Patient` read, Bulk Data `$export`. |

Single Next.js project (App Router, TypeScript, Tailwind); API routes and frontend deploy together as one Vercel project.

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

A PA submitted through the Provider App is retrievable moments later through the Patient Access API's own, separately-authorized token: same record, two independently secured doors.

## What's real vs. simplified

| Area | Real | Simplified |
|---|---|---|
| FHIR resources & operations | `$submit`, `$inquire`, CapabilityStatement follow the real specs; `$submit` takes a genuine `Parameters` → `Bundle` payload. | None |
| Peer authentication | Gated by credential (`x-agadia-peer-key` / `Authorization: Bearer`). | Shared secret, stand-in for OAuth2 client-credentials. |
| Adjudication | Real rules engine; pended cases resolve through a second API call. | Three predictable outcomes, not a full clinical review system. |
| Persistence | Redis (Upstash), connected in production; verified writing real records. | In-memory fallback, used only when running locally without Redis env vars set. |
| SMART App Launch (Provider App) | Real OAuth2 + PKCE against the public SMART Health IT sandbox. | "Skip to demo mode" available, same workflow, mock patient. |
| Patient Access OAuth2 server | From-scratch, fully enforced: auth code, PKCE, tokens, introspection, revocation. | Patient login auto-approves a single demo patient. |

## Regulatory alignment: CMS-0057-F

| Requirement | Where it's covered |
|---|---|
| Real-time Prior Authorization API | `Claim/$submit`, `Claim/:id`, `Claim/:id/$resolve`; real-time or bounded (72hr/7-day) decisions in the adjudication logic. |
| Specific denial reasons | Every denial returns a concrete reason and disposition. |
| CRD & DTR | CDS Hooks endpoint and DTR questionnaire in the SMART app. |
| Provider Access API / Payer-to-Payer API | Not built in this prototype. See [Roadmap](#roadmap). |

## Regulatory alignment: ONC § 170.315(g)(10)

The **Patient Access API** (`/patient-access`, `/api/oauth/*`, `/api/fhir/Patient`, `/api/fhir/Claim` search, `/api/fhir/$export`) is aligned with g(10)'s technical requirements, not formally certified:

| g(10) requirement | Status |
|---|---|
| SMART App Launch discovery | ✅ Discovery document published |
| Authorization code + PKCE, granular scopes | ✅ S256 PKCE; `patient/Patient.read`, `patient/Claim.read` |
| US Core-profiled `Patient` resource | ✅ Required identifier/name/gender/birthDate present |
| Refresh tokens (≥ 3 months) | ✅ 90-day validity, rotation on use |
| Token introspection (RFC 7662) | ✅ Implemented |
| Token revocation within 1 hour (RFC 7009) | ✅ Effective immediately |
| SMART Backend Services + Bulk Data `$export` | ✅ `client_credentials` grant, async export, NDJSON output |
| Formal ONC certification | Planned follow-on: Inferno test kit |
| Full US Core resource catalog | Scoped to `Patient` and `Claim`; more resources are a next step |
| Identity-proofed patient login | Single auto-approved demo patient for now |
| Bulk Data filtering (`_type`, `_since`) | Fixed two-file export for now |

## Roadmap

- Real OAuth2 client-credentials per peer system, replacing the shared peer key.
- Full relational database (Postgres) once the data model outgrows key-value lookups.
- Expand `$submit` Bundle handling to the full PAS resource profile.
- Register a real client with an EHR sandbox (Epic/Cerner).
- Build the Provider Access and Payer-to-Payer APIs.
- Pursue formal § 170.315(g)(10) certification via the Inferno test kit and an ONC-Authorized Certification Body.
