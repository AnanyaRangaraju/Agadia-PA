// Builds and parses a Da Vinci PAS–shaped $submit payload.
//
// Real spec: POST [base]/Claim/$submit with a Parameters resource whose
// "resource" parameter is a Bundle (type=collection) containing, in order,
// a Claim (use=preauthorization), the Patient, Coverage, and any supporting
// resources (Practitioner, Organization, QuestionnaireResponse for DTR
// answers, etc.) referenced from the Claim.
// See: http://hl7.org/fhir/us/davinci-pas/STU2/

export interface PasSubmitInput {
  patientId: string;
  patientName: string;
  practitionerName: string;
  insurerName: string;
  itemRequested: string;
  ndcOrCpt: string;
  diagnosisCode: string;
  diagnosisText: string;
  quantity: string;
  dtrAnswers: Record<string, string>;
}

export function buildPasSubmitParameters(input: PasSubmitInput, claimId: string) {
  const claim = {
    resourceType: "Claim",
    id: claimId,
    status: "active",
    use: "preauthorization",
    type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/claim-type", code: "pharmacy" }] },
    patient: { reference: `Patient/${input.patientId}`, display: input.patientName },
    created: new Date().toISOString(),
    provider: { display: input.practitionerName },
    insurer: { display: input.insurerName },
    item: [
      {
        sequence: 1,
        productOrService: {
          coding: [{ code: input.ndcOrCpt, display: input.itemRequested }],
        },
        quantity: { value: Number(input.quantity) || 1 },
      },
    ],
    diagnosis: [
      {
        sequence: 1,
        diagnosisCodeableConcept: {
          coding: [{ system: "http://hl7.org/fhir/sid/icd-10-cm", code: input.diagnosisCode, display: input.diagnosisText }],
        },
      },
    ],
    supportingInfo: [
      {
        sequence: 1,
        category: { coding: [{ code: "info" }] },
        valueReference: { reference: "QuestionnaireResponse/dtr-answers" },
      },
    ],
  };

  const patient = {
    resourceType: "Patient",
    id: input.patientId,
    name: [{ text: input.patientName }],
  };

  const questionnaireResponse = {
    resourceType: "QuestionnaireResponse",
    id: "dtr-answers",
    status: "completed",
    item: Object.entries(input.dtrAnswers).map(([linkId, value]) => ({
      linkId,
      text: linkId.replace(/_/g, " "),
      answer: [{ valueString: value }],
    })),
  };

  const bundle = {
    resourceType: "Bundle",
    type: "collection",
    entry: [
      { fullUrl: `urn:uuid:claim-${claimId}`, resource: claim },
      { fullUrl: `urn:uuid:patient-${input.patientId}`, resource: patient },
      { fullUrl: "urn:uuid:dtr-answers", resource: questionnaireResponse },
    ],
  };

  return {
    resourceType: "Parameters",
    parameter: [{ name: "resource", resource: bundle }],
  };
}

/** Extracts the flat fields the adjudication engine needs from a PAS Parameters/Bundle payload. */
export function parsePasSubmitParameters(body: {
  resourceType?: string;
  parameter?: { name: string; resource?: { resourceType: string; entry?: { resource: Record<string, unknown> }[] } }[];
}): PasSubmitInput | null {
  if (body.resourceType !== "Parameters") return null;

  const resourceParam = body.parameter?.find((p) => p.name === "resource");
  const bundle = resourceParam?.resource;
  if (!bundle || bundle.resourceType !== "Bundle" || !bundle.entry) return null;

  const resources = bundle.entry.map((e) => e.resource);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const claim = resources.find((r: any) => r.resourceType === "Claim") as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const patient = resources.find((r: any) => r.resourceType === "Patient") as any;
  const questionnaireResponse = resources.find(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (r: any) => r.resourceType === "QuestionnaireResponse"
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ) as any;

  if (!claim) return null;

  const dtrAnswers: Record<string, string> = {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (questionnaireResponse?.item || []).forEach((item: any) => {
    dtrAnswers[item.linkId] = item.answer?.[0]?.valueString || "";
  });

  const patientRef: string = claim.patient?.reference || "";
  const patientId = patientRef.split("/")[1] || patient?.id || "";

  return {
    patientId,
    patientName: claim.patient?.display || patient?.name?.[0]?.text || "Unknown Patient",
    practitionerName: claim.provider?.display || "Unknown Provider",
    insurerName: claim.insurer?.display || "Demo Health Plan",
    itemRequested: claim.item?.[0]?.productOrService?.coding?.[0]?.display || "",
    ndcOrCpt: claim.item?.[0]?.productOrService?.coding?.[0]?.code || "",
    diagnosisCode: claim.diagnosis?.[0]?.diagnosisCodeableConcept?.coding?.[0]?.code || "",
    diagnosisText: claim.diagnosis?.[0]?.diagnosisCodeableConcept?.coding?.[0]?.display || "",
    quantity: String(claim.item?.[0]?.quantity?.value || "1"),
    dtrAnswers,
  };
}
