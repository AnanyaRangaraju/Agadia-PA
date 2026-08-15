import { NextRequest, NextResponse } from "next/server";
import { DEMO_PEER_API_KEY } from "@/lib/peerKey";

// Simplified peer-authentication check for the PAS API.
//
// The real Da Vinci PAS spec expects OAuth2 client-credentials auth for
// system-to-system (payer <-> provider/EHR/pharmacy-hub) calls. A full
// OAuth2 client-credentials token endpoint is out of scope for a demo, but
// this enforces the same shape of thing: callers must present a shared
// peer credential, so the API is not open to the internet with zero auth.
//
// Set PEER_API_KEY in your Vercel project's environment variables for a
// real deployment. A default demo key is used if it's not set, so local
// dev and a fresh Vercel deploy work out of the box - swap it before
// this goes anywhere near real data.
export function getConfiguredPeerKey() {
  return process.env.PEER_API_KEY || DEMO_PEER_API_KEY;
}

export function requirePeerAuth(req: NextRequest): NextResponse | null {
  const configuredKey = getConfiguredPeerKey();
  const header = req.headers.get("authorization");
  const bearer = header?.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : null;
  const apiKeyHeader = req.headers.get("x-agadia-peer-key");
  const suppliedKey = bearer || apiKeyHeader;

  if (!suppliedKey || suppliedKey !== configuredKey) {
    return NextResponse.json(
      {
        resourceType: "OperationOutcome",
        issue: [
          {
            severity: "error",
            code: "security",
            diagnostics:
              "Peer authentication required. Provide a valid credential via 'Authorization: Bearer <key>' or 'x-agadia-peer-key' header.",
          },
        ],
      },
      { status: 401, headers: { "Content-Type": "application/fhir+json" } }
    );
  }
  return null;
}
