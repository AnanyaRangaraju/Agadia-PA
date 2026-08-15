// Builds a US Core-profiled Patient resource - required by § 170.315(g)(10),
// which mandates the "must support" elements of the US Core Patient profile
// for anything returned from a patient-facing read.
// See: http://hl7.org/fhir/us/core/StructureDefinition-us-core-patient.html

export interface DemoPatient {
  id: string;
  givenName: string;
  familyName: string;
  gender: "male" | "female" | "other" | "unknown";
  birthDate: string;
  mrn: string;
}

export const DEMO_PATIENT: DemoPatient = {
  id: "demo-patient-001",
  givenName: "Jordan",
  familyName: "Alvarez",
  gender: "unknown",
  birthDate: "1985-03-12",
  mrn: "MRN-778214",
};

export function buildUsCorePatient(p: DemoPatient = DEMO_PATIENT) {
  return {
    resourceType: "Patient",
    id: p.id,
    meta: {
      profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-patient"],
    },
    identifier: [
      {
        system: "http://agadia-hub-services.example.org/mrn",
        value: p.mrn,
      },
    ],
    name: [
      {
        use: "official",
        family: p.familyName,
        given: [p.givenName],
      },
    ],
    gender: p.gender,
    birthDate: p.birthDate,
    address: [
      {
        use: "home",
        line: ["124 Cedar Grove Ln"],
        city: "Bethesda",
        state: "MD",
        postalCode: "20814",
        country: "US",
      },
    ],
    telecom: [{ system: "phone", value: "555-0142", use: "mobile" }],
  };
}

/** Shapes a saved PAS record as a US Core-adjacent Claim resource for the patient-facing read API. */
export function buildPatientFacingClaim(record: {
  id: string;
  createdAt: string;
  status: string;
  patientId: string;
  itemRequested: string;
  ndcOrCpt: string;
  decisionReason: string;
  disposition: string;
}) {
  return {
    resourceType: "Claim",
    id: record.id,
    status: "active",
    use: "preauthorization",
    type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/claim-type", code: "pharmacy" }] },
    patient: { reference: `Patient/${record.patientId}` },
    created: record.createdAt,
    item: [
      {
        sequence: 1,
        productOrService: { coding: [{ code: record.ndcOrCpt, display: record.itemRequested }] },
      },
    ],
    extension: [
      {
        url: "http://agadia-hub-services.example.org/StructureDefinition/pas-status",
        valueString: record.status,
      },
      {
        url: "http://agadia-hub-services.example.org/StructureDefinition/pas-decision-reason",
        valueString: record.decisionReason,
      },
    ],
  };
}
