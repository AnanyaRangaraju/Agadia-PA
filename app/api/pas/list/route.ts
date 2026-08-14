import { NextResponse } from "next/server";
import { listRecords } from "@/lib/store";

// Convenience non-FHIR endpoint for the demo dashboard's "recent submissions" list.
export async function GET() {
  const records = listRecords().map((r) => ({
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
