import { NextRequest, NextResponse } from "next/server";
import { requireOAuthScope } from "@/lib/oauthAuth";
import { buildPatientFacingClaim } from "@/lib/uscore";
import { listRecords } from "@/lib/store";

// GET /api/fhir/Claim?patient=<id> - patient-facing Claim search, part of
// the g(10)-aligned Patient Access surface. Distinct from the peer-key-gated
// $submit/$inquire endpoints used by provider systems - this is the patient
// (via their authorized app) reading their own prior-authorization history,
// scoped to their own compartment only.
export async function GET(req: NextRequest) {
  const auth = await requireOAuthScope(req, "Claim", "rs");
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const requestedPatient = searchParams.get("patient");

  const effectivePatient = auth.token.patientId || requestedPatient;
  if (auth.token.patientId && requestedPatient && requestedPatient !== auth.token.patientId) {
    return NextResponse.json(
      { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "forbidden", diagnostics: "Token is scoped to a different patient compartment." }] },
      { status: 403, headers: { "Content-Type": "application/fhir+json" } }
    );
  }
  if (!effectivePatient) {
    return NextResponse.json(
      { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "required", diagnostics: "A 'patient' search parameter is required." }] },
      { status: 400, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  const records = (await listRecords()).filter((r) => r.patientId === effectivePatient);

  const bundle = {
    resourceType: "Bundle",
    type: "searchset",
    total: records.length,
    entry: records.map((r) => ({
      resource: buildPatientFacingClaim(r),
    })),
  };

  return NextResponse.json(bundle, { headers: { "Content-Type": "application/fhir+json" } });
}
