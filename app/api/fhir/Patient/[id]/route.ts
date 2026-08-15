import { NextRequest, NextResponse } from "next/server";
import { requireOAuthScope } from "@/lib/oauthAuth";
import { buildUsCorePatient, DEMO_PATIENT } from "@/lib/uscore";

// GET /api/fhir/Patient/:id - the "Patient Access" read, part of the
// g(10)-aligned surface. Requires a SMART-issued bearer token (not the peer
// key used by the PAS $submit/$inquire endpoints) scoped to patient/Patient.read,
// and only returns the token's own patient compartment - not an open lookup.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireOAuthScope(req, "Patient", "read");
  if (auth.error) return auth.error;

  if (auth.token.patientId && auth.token.patientId !== id) {
    return NextResponse.json(
      {
        resourceType: "OperationOutcome",
        issue: [
          {
            severity: "error",
            code: "forbidden",
            diagnostics: "Token is scoped to a different patient compartment.",
          },
        ],
      },
      { status: 403, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  if (id !== DEMO_PATIENT.id) {
    return NextResponse.json(
      { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "not-found", diagnostics: "Unknown patient." }] },
      { status: 404, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  return NextResponse.json(buildUsCorePatient(), { headers: { "Content-Type": "application/fhir+json" } });
}
