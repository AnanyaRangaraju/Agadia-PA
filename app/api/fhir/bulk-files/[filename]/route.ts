import { NextRequest, NextResponse } from "next/server";
import { getAccessToken, hasAnySystemScope } from "@/lib/oauthStore";
import { listRecords } from "@/lib/store";
import { buildUsCorePatient, buildPatientFacingClaim, DEMO_PATIENT } from "@/lib/uscore";

// GET /api/fhir/bulk-files/:filename - serves the NDJSON output files a
// Bulk Data export manifest points at. Per spec these also require the
// bearer token (files aren't public just because you have the URL).
export async function GET(req: NextRequest, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  const header = req.headers.get("authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const data = token ? await getAccessToken(token) : null;
  if (!data || !hasAnySystemScope(data.scope)) {
    return NextResponse.json(
      { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "security", diagnostics: "Bulk file downloads require the same system-level bearer token used to kick off the export." }] },
      { status: 401, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  if (filename === "patients.ndjson") {
    const ndjson = JSON.stringify(buildUsCorePatient(DEMO_PATIENT));
    return new NextResponse(ndjson + "\n", { headers: { "Content-Type": "application/fhir+ndjson" } });
  }

  if (filename === "claims.ndjson") {
    const records = await listRecords();
    const ndjson = records.map((r) => JSON.stringify(buildPatientFacingClaim(r))).join("\n");
    return new NextResponse(ndjson + (records.length ? "\n" : ""), { headers: { "Content-Type": "application/fhir+ndjson" } });
  }

  return NextResponse.json(
    { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "not-found", diagnostics: "Unknown export file." }] },
    { status: 404, headers: { "Content-Type": "application/fhir+json" } }
  );
}
