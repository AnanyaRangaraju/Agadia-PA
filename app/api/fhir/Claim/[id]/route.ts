import { NextRequest, NextResponse } from "next/server";
import { getRecord } from "@/lib/store";
import { requirePeerAuth } from "@/lib/auth";

// GET /api/fhir/Claim/:id
// Acts as the read-back / $inquire-equivalent status check: given a preauthorization
// id issued by $submit, return the current ClaimResponse. Status can change over
// time as clinical review completes - see the sibling $resolve route for pended cases.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = requirePeerAuth(req);
  if (authError) return authError;

  const { id } = await params;
  const record = await getRecord(id);

  if (!record) {
    return NextResponse.json(
      {
        resourceType: "OperationOutcome",
        issue: [{ severity: "error", code: "not-found", diagnostics: `No prior authorization found with id ${id}` }],
      },
      { status: 404, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  return NextResponse.json(
    {
      preAuthId: record.id,
      status: record.status,
      reason: record.decisionReason,
      disposition: record.disposition,
      updatedAt: record.updatedAt,
      claimResponseBundle: record.claimResponseBundle,
    },
    { headers: { "Content-Type": "application/fhir+json" } }
  );
}
