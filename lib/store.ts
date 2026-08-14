// In-memory PAS (Prior Authorization Support) data store.
// This simulates Agadia's Hub Services prior-auth backend for demo purposes.
// In production this would be a real database behind the FHIR-facing API layer.

export type PasStatus = "pended" | "approved" | "denied" | "partial";

export interface PasRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: PasStatus;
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
  decisionReason: string;
  disposition: string;
  claimBundle: unknown;
  claimResponseBundle: unknown;
}

const records = new Map<string, PasRecord>();

let counter = 1000;
export function nextId(prefix: string) {
  counter += 1;
  return `${prefix}-${counter}`;
}

export function saveRecord(record: PasRecord) {
  records.set(record.id, record);
  return record;
}

export function getRecord(id: string) {
  return records.get(id);
}

export function listRecords() {
  return Array.from(records.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

/**
 * Simulated adjudication engine.
 * Mirrors the kind of rules PAHub/Hub Services would run:
 *  - certain drug classes auto-pend for clinical review
 *  - missing step-therapy documentation -> denial
 *  - otherwise approve with a real-time (X12/278-equivalent) decision,
 *    which is the core CMS-0057-F requirement: real-time or 72hr/7day decisions
 *    instead of the old fax/phone process.
 */
export function adjudicate(input: {
  itemRequested: string;
  diagnosisCode: string;
  dtrAnswers: Record<string, string>;
}): { status: PasStatus; reason: string; disposition: string } {
  const { dtrAnswers } = input;

  const triedAndFailed = dtrAnswers["step_therapy_tried_and_failed"] === "yes";
  const priorTherapyDocumented = dtrAnswers["prior_therapy_documented"] === "yes";
  const clinicalRationale = (dtrAnswers["clinical_rationale"] || "").trim();

  if (!priorTherapyDocumented && !triedAndFailed) {
    return {
      status: "denied",
      reason:
        "Step therapy requirement not met: no documentation of a required first-line therapy trial or exception.",
      disposition:
        "Adverse determination issued per plan step-therapy policy. Provider may submit a peer-to-peer review request or an exception request with supporting clinical documentation.",
    };
  }

  if (clinicalRationale.length < 10) {
    return {
      status: "pended",
      reason:
        "Insufficient clinical rationale supplied on the DTR questionnaire for automated adjudication.",
      disposition:
        "Routed to clinical pharmacist review queue. Per CMS-0057-F, a determination is due within 72 hours (urgent) or 7 calendar days (standard).",
    };
  }

  return {
    status: "approved",
    reason: "Clinical criteria met based on submitted documentation and diagnosis/therapy history.",
    disposition:
      "Authorization approved in real time. Authorization number issued; valid for 90 days from issue date.",
  };
}
