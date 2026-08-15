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
