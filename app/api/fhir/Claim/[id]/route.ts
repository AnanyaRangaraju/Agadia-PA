import { NextRequest, NextResponse } from "next/server";
import { getRecord } from "@/lib/store";

// GET /api/fhir/Claim/:id
// Acts as the read-back / $inquire-equivalent status check: given a preauthorization
// id issued by $submit, return the current ClaimResponse (status may change over time
// in a real system as clinical review completes — here it's stable once adjudicated).
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const record = getRecord(id);

  if (!record) {
    return NextResponse.json(
      { error: `No prior authorization found with id ${id}` },
      { status: 404 }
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
