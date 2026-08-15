import { NextResponse } from "next/server";
import { listRecords } from "@/lib/store";

// Convenience non-FHIR endpoint for the demo dashboard's "recent submissions" list.
// Intentionally not peer-auth-gated — this is a read-only UI helper, not the PAS API surface.
export async function GET() {
  const records = (await listRecords()).map((r) => ({
    id: r.id,
    status: r.status,
    patientName: r.patientName,
    itemRequested: r.itemRequested,
    insurerName: r.insurerName,
    createdAt: r.createdAt,
    disposition: r.disposition,
  }));
  return NextResponse.json({ records });
}
