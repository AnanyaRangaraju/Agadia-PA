import { NextResponse } from "next/server";

// CDS Hooks discovery endpoint. This is the "Coverage Requirements Discovery" (CRD)
// piece of the Da Vinci Burden Reduction suite referenced by CMS-0057-F: an EHR calls
// this at order time to ask "does this order need a prior authorization?"
export async function GET() {
  return NextResponse.json({
    services: [
      {
        hook: "order-select",
        title: "Agadia Hub Services - Coverage Requirements Discovery",
        description:
          "Checks whether a specialty medication order requires prior authorization, and if so, links out to the SMART on FHIR DTR/PAS app to complete it.",
        id: "order-select",
      },
    ],
  });
}
