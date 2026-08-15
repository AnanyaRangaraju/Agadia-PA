import { NextRequest, NextResponse } from "next/server";
import { getRecord, saveRecord, resolvePended } from "@/lib/store";
import { requirePeerAuth } from "@/lib/auth";

// POST /api/fhir/Claim/:id/$resolve
// Not a standard PAS operation name - this is a demo-only extension that simulates
// a clinical pharmacist completing manual review on a "pended" request, so the
// prototype can show the full lifecycle (pended -> approved/denied) instead of
// leaving pended cases as a dead end.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = requirePeerAuth(req);
  if (authError) return authError;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const outcome: "approved" | "denied" = body.outcome === "denied" ? "denied" : "approved";
  const note: string = body.note || "reviewer determined criteria were met on manual review.";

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
  if (record.status !== "pended") {
    return NextResponse.json(
      {
        resourceType: "OperationOutcome",
        issue: [
          {
            severity: "error",
            code: "invalid",
            diagnostics: `Prior authorization ${id} is already in a terminal state (${record.status}) and cannot be resolved again.`,
          },
        ],
      },
      { status: 409, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  const { status, reason, disposition } = resolvePended(outcome, note);
  const now = new Date().toISOString();

  const updated = {
    ...record,
    status,
    decisionReason: reason,
    disposition,
    updatedAt: now,
  };

  const bundle = record.claimResponseBundle as {
    entry: { resource: Record<string, unknown> }[];
  };
  if (bundle?.entry?.[0]?.resource) {
    bundle.entry[0].resource.outcome = status === "approved" ? "complete" : "error";
    bundle.entry[0].resource.disposition = disposition;
  }
  updated.claimResponseBundle = bundle;

  await saveRecord(updated);

  return NextResponse.json(
    {
      preAuthId: id,
      status,
      reason,
      disposition,
      claimResponseBundle: updated.claimResponseBundle,
    },
    { headers: { "Content-Type": "application/fhir+json" } }
  );
}
