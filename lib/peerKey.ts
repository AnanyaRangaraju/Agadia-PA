// Shared constant only - safe to import from both server routes and client
// components (no next/server dependency here).
export const DEMO_PEER_API_KEY = "agadia-demo-peer-key-2026";

// Client-side callers (the SMART app itself, acting as a peer of the PAS API)
// use this. In a real deployment each peer would get its own OAuth2
// client-credentials, not a shared public constant baked into client JS -
// this is demo-grade auth to make the "peer connection" concept visible and
// testable, not production security.
export const CLIENT_PEER_API_KEY =
  process.env.NEXT_PUBLIC_PEER_API_KEY || DEMO_PEER_API_KEY;

// Demo SMART Backend Services client (system-to-system, used for Bulk Data /
// population-services access under the g(10)-aligned Patient Access API).
// A real deployment would use a registered client with an asymmetric JWT
// client assertion, not a shared secret - this is a demo-grade stand-in,
// same spirit as the peer key above.
export const DEMO_BACKEND_CLIENT_ID = "agadia-demo-backend-client";
export const DEMO_BACKEND_CLIENT_SECRET = "agadia-demo-backend-secret-2026";

export function getConfiguredBackendSecret() {
  return process.env.BACKEND_CLIENT_SECRET || DEMO_BACKEND_CLIENT_SECRET;
}

// Demo standalone-launch client id for the patient-facing app (app/patient-access).
export const DEMO_PATIENT_APP_CLIENT_ID = "agadia-demo-patient-app";
