import { NextRequest, NextResponse } from "next/server";
import { adjudicate, nextId, saveRecord } from "@/lib/store";

// POST /api/fhir/Claim/$submit
// Implements (a simplified version of) the Da Vinci PAS $submit operation.
// Input: a small JSON payload describing the PA request (built by the SMART app
// from FHIR context + DTR questionnaire answers) instead of a full FHIR Bundle,
// to keep the demo fast — the response is still a real FHIR-shaped Bundle
// containing a ClaimResponse, matching what a payer PAS server returns.
export async function POST(req: NextRequest) {
  const body = await req.json();

  const {
    patientId,
    patientName,
    practitionerName,
    insurerName,
    itemRequested,
    ndcOrCpt,
    diagnosisCode,
    diagnosisText,
    quantity,
    dtrAnswers,
  } = body;

  if (!patientId || !itemRequested || !diagnosisCode) {
    return NextResponse.json(
      { error: "patientId, itemRequested, and diagnosisCode are required" },
      { status: 400 }
    );
  }

  const id = nextId("PA");
  const now = new Date().toISOString();

  const { status, reason, disposition } = adjudicate({
    itemRequested,
    diagnosisCode,
    dtrAnswers: dtrAnswers || {},
  });

  const claimBundle = {
    resourceType: "Bundle",
    type: "collection",
    entry: [
      {
        resource: {
          resourceType: "Claim",
          id,
          status: "active",
          use: "preauthorization",
          patient: { reference: `Patient/${patientId}`, display: patientName },
          provider: { display: practitionerName },
          insurer: { display: insurerName },
          item: [
            {
              sequence: 1,
              productOrService: {
                coding: [{ code: ndcOrCpt, display: itemRequested }],
              },
              quantity: { value: Number(quantity) || 1 },
            },
          ],
          diagnosis: [
            {
              sequence: 1,
              diagnosisCodeableConcept: {
                coding: [{ code: diagnosisCode, display: diagnosisText }],
              },
            },
          ],
        },
      },
    ],
  };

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
          patient: { reference: `Patient/${patientId}`, display: patientName },
          created: now,
          insurer: { display: insurerName },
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

  saveRecord({
    id,
    createdAt: now,
    updatedAt: now,
    status,
    patientId,
    patientName: patientName || "Unknown Patient",
    practitionerName: practitionerName || "Unknown Provider",
    insurerName: insurerName || "Demo Health Plan",
    itemRequested,
    ndcOrCpt: ndcOrCpt || "",
    diagnosisCode,
    diagnosisText: diagnosisText || "",
    quantity: quantity || "1",
    dtrAnswers: dtrAnswers || {},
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
