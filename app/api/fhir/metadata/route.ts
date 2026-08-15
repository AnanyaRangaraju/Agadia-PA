import { NextResponse } from "next/server";

// Minimal FHIR CapabilityStatement advertising Da Vinci PAS-style support.
// A real implementation would conform fully to:
// http://hl7.org/fhir/us/davinci-pas/STU2/CapabilityStatement-pas-server.html
export async function GET() {
  const capabilityStatement = {
    resourceType: "CapabilityStatement",
    status: "active",
    date: new Date().toISOString(),
    publisher: "Agadia Systems — Hub Services (prototype)",
    kind: "instance",
    software: {
      name: "Agadia Hub Services PAS Prototype",
      version: "0.1.0",
    },
    implementation: {
      description:
        "Prototype Prior Authorization Support (PAS) API demonstrating CMS-0057-F real-time prior authorization decisioning.",
    },
    fhirVersion: "4.0.1",
    format: ["json"],
    rest: [
      {
        mode: "server",
        security: {
          description:
            "Peer (system-to-system) calls require a shared credential via 'Authorization: Bearer <key>' or 'x-agadia-peer-key'. Demo stand-in for full OAuth2 client-credentials auth.",
        },
        resource: [
          {
            type: "Claim",
            operation: [
              { name: "submit", definition: "http://hl7.org/fhir/us/davinci-pas/OperationDefinition/Claim-submit" },
              { name: "inquire", definition: "http://hl7.org/fhir/us/davinci-pas/OperationDefinition/Claim-inquire" },
            ],
          },
        ],
      },
    ],
  };

  return NextResponse.json(capabilityStatement, {
    headers: { "Content-Type": "application/fhir+json" },
  });
}
