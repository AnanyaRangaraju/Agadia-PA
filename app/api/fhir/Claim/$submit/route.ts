import { NextRequest, NextResponse } from "next/server";
import { adjudicate, nextId, saveRecord } from "@/lib/store";
import { requirePeerAuth } from "@/lib/auth";
import { buildPasSubmitParameters, parsePasSubmitParameters, PasSubmitInput } from "@/lib/pasBundle";

// POST /api/fhir/Claim/$submit
// Implements the Da Vinci PAS $submit operation.
//
// Accepts EITHER:
//   (a) a full spec-shaped Parameters resource wrapping a Bundle
//       (Claim + Patient + QuestionnaireResponse) - what the SMART app sends, or
//   (b) a flat convenience JSON body - handy for quick curl/Postman testing.
// Both produce the same real-time adjudication and a FHIR-shaped ClaimResponse.
export async function POST(req: NextRequest) {
  const authError = requirePeerAuth(req);
  if (authError) return authError;

  const body = await req.json();

  const parsed: PasSubmitInput | null = parsePasSubmitParameters(body);
  const input: PasSubmitInput = parsed || {
    patientId: body.patientId,
    patientName: body.patientName,
    practitionerName: body.practitionerName,
    insurerName: body.insurerName,
    itemRequested: body.itemRequested,
    ndcOrCpt: body.ndcOrCpt,
    diagnosisCode: body.diagnosisCode,
    diagnosisText: body.diagnosisText,
    quantity: body.quantity,
    dtrAnswers: body.dtrAnswers || {},
  };

  if (!input.patientId || !input.itemRequested || !input.diagnosisCode) {
    return NextResponse.json(
      {
        resourceType: "OperationOutcome",
        issue: [
          {
            severity: "error",
            code: "required",
            diagnostics:
              "patientId, itemRequested, and diagnosisCode are required (either flat or inside the Claim resource).",
          },
        ],
      },
      { status: 400, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  const id = await nextId("PA");
  const now = new Date().toISOString();

  const { status, reason, disposition } = adjudicate({
    itemRequested: input.itemRequested,
    diagnosisCode: input.diagnosisCode,
    dtrAnswers: input.dtrAnswers || {},
  });

  const claimBundle = buildPasSubmitParameters(input, id);

  const claimResponseBundle = {
    resourceType: "Bundle",
    type: "collection",
    entry: [
      {
        resource: {
          resourceType: "ClaimResponse",
          id: `CR-${id}`,
          status: "active",
          type: { coding: [{ code: "preauthorization" }] },
          use: "preauthorization",
          patient: { reference: `Patient/${input.patientId}`, display: input.patientName },
          created: now,
          insurer: { display: input.insurerName },
          outcome: status === "approved" ? "complete" : status === "denied" ? "error" : "queued",
          disposition,
          preAuthRef: id,
          item: [
            {
              itemSequence: 1,
              adjudication: [
                {
                  category: { coding: [{ code: "eligible" }] },
                  reason: { coding: [{ display: reason }] },
                },
              ],
            },
          ],
        },
      },
    ],
  };

  await saveRecord({
    id,
    createdAt: now,
    updatedAt: now,
    status,
    patientId: input.patientId,
    patientName: input.patientName || "Unknown Patient",
    practitionerName: input.practitionerName || "Unknown Provider",
    insurerName: input.insurerName || "Demo Health Plan",
    itemRequested: input.itemRequested,
    ndcOrCpt: input.ndcOrCpt || "",
    diagnosisCode: input.diagnosisCode,
    diagnosisText: input.diagnosisText || "",
    quantity: input.quantity || "1",
    dtrAnswers: input.dtrAnswers || {},
    decisionReason: reason,
    disposition,
    claimBundle,
    claimResponseBundle,
  });

  return NextResponse.json(
    {
      preAuthId: id,
      status,
      reason,
      disposition,
      claimResponseBundle,
    },
    { status: 201, headers: { "Content-Type": "application/fhir+json" } }
  );
}
