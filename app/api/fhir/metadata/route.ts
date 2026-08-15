import { NextResponse } from "next/server";

// FHIR CapabilityStatement covering both surfaces this prototype exposes:
//  - the Da Vinci PAS-style Prior Authorization API (peer-key auth), and
//  - the g(10)-aligned Patient Access / population-services API (SMART OAuth2).
// A real implementation would conform fully to:
// http://hl7.org/fhir/us/davinci-pas/STU2/CapabilityStatement-pas-server.html
// and http://hl7.org/fhir/us/core/CapabilityStatement-us-core-server.html
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;

  const capabilityStatement = {
    resourceType: "CapabilityStatement",
    status: "active",
    date: new Date().toISOString(),
    publisher: "Agadia Systems - Hub Services (prototype)",
    kind: "instance",
    software: {
      name: "Agadia Hub Services PAS Prototype",
      version: "0.2.0",
    },
    implementation: {
      description:
        "Prototype Prior Authorization Support (PAS) API demonstrating CMS-0057-F real-time prior authorization decisioning, plus a Patient Access / population-services surface built to align with the technical requirements of ONC § 170.315(g)(10) (not formally ONC-certified - certification requires accredited third-party testing, which is out of scope for a prototype).",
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
      {
        mode: "server",
        documentation: "Patient Access / population-services API, aligned with § 170.315(g)(10)'s technical requirements.",
        security: {
          service: [
            { coding: [{ system: "http://terminology.hl7.org/CodeSystem/restful-security-service", code: "SMART-on-FHIR" }] },
          ],
          extension: [
            {
              url: "http://fhir-registry.smarthealthit.org/StructureDefinition/oauth-uris",
              extension: [
                { url: "authorize", valueUri: `${origin}/api/oauth/authorize` },
                { url: "token", valueUri: `${origin}/api/oauth/token` },
                { url: "introspect", valueUri: `${origin}/api/oauth/introspect` },
                { url: "revoke", valueUri: `${origin}/api/oauth/revoke` },
              ],
            },
          ],
          description:
            "SMART App Launch (standalone patient launch) for patient-facing reads; SMART Backend Services (client_credentials) for Bulk Data / population-services export. Discovery document: /.well-known/smart-configuration.",
        },
        resource: [
          {
            type: "Patient",
            profile: "http://hl7.org/fhir/us/core/StructureDefinition/us-core-patient",
            interaction: [{ code: "read" }],
          },
          {
            type: "Claim",
            interaction: [{ code: "read" }, { code: "search-type" }],
            searchParam: [{ name: "patient", type: "reference" }],
          },
        ],
        operation: [
          {
            name: "export",
            definition: "http://hl7.org/fhir/uv/bulkdata/OperationDefinition/export",
            documentation: "System-level Bulk Data Access export (population services). Requires a system-scoped bearer token and 'Prefer: respond-async'.",
          },
        ],
      },
    ],
  };

  return NextResponse.json(capabilityStatement, {
    headers: { "Content-Type": "application/fhir+json" },
  });
}
