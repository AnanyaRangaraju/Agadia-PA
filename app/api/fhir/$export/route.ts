import { NextRequest, NextResponse } from "next/server";
import { getAccessToken, hasAnySystemScope, saveBulkJob, randomToken } from "@/lib/oauthStore";

function unauthorized(description: string) {
  return NextResponse.json(
    { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "security", diagnostics: description }] },
    { status: 401, headers: { "Content-Type": "application/fhir+json" } }
  );
}

// GET /api/fhir/$export - system-level Bulk Data Access kick-off
// (HL7 FHIR Bulk Data Access v1.0.1 STU 1), the "population services" half
// of § 170.315(g)(10). Requires a SMART Backend Services (client_credentials)
// token with a system/*.rs-shaped scope - this exports data across
// patients, which only a backend system integration should be able to
// trigger, not a single patient's own app.
export async function GET(req: NextRequest) {
  const header = req.headers.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return unauthorized("Missing bearer token. Obtain one via grant_type=client_credentials at /api/oauth/token.");
  }
  const token = header.slice(7).trim();
  const data = await getAccessToken(token);
  if (!data) return unauthorized("Token is invalid, expired, or has been revoked.");
  if (!hasAnySystemScope(data.scope)) {
    return unauthorized(`Token scope '${data.scope}' does not grant system-level (Bulk Data) access.`);
  }

  const acceptsAsync = (req.headers.get("prefer") || "").includes("respond-async");
  if (!acceptsAsync) {
    return NextResponse.json(
      {
        resourceType: "OperationOutcome",
        issue: [{ severity: "error", code: "invalid", diagnostics: "Bulk export requires the 'Prefer: respond-async' header per the Bulk Data Access spec." }],
      },
      { status: 400, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  const jobId = randomToken(12);
  await saveBulkJob(jobId, { status: "in-progress", scope: data.scope, createdAt: Date.now() });

  const origin = new URL(req.url).origin;
  return new NextResponse(null, {
    status: 202,
    headers: { "Content-Location": `${origin}/api/fhir/bulk-status/${jobId}` },
  });
}
