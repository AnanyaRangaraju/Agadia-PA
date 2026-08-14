import { NextRequest, NextResponse } from "next/server";

// A stripped-down CRD (Coverage Requirements Discovery) CDS Hooks service.
// In a real EHR integration this fires automatically when a provider selects a
// specialty drug order; it returns a "card" telling them a PA is required and
// a SMART Link to launch the DTR/PAS app pre-populated with that order's context.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const patientId = body?.context?.patientId || body?.patient || "example-patient";

  return NextResponse.json({
    cards: [
      {
        summary: "Prior authorization required for this specialty medication",
        indicator: "warning",
        detail:
          "This order matches a specialty drug requiring prior authorization under the patient's plan. Launch the SMART on FHIR prior-auth app to complete the Documentation Templates and Rules (DTR) questionnaire and submit the request in real time.",
        source: {
          label: "Agadia Hub Services",
        },
        links: [
          {
            label: "Launch Prior Authorization App",
            url: `/launch?patient=${encodeURIComponent(patientId)}`,
            type: "smart",
          },
        ],
      },
    ],
  });
}
