import { NextRequest, NextResponse } from "next/server";
import { getBulkJob, saveBulkJob } from "@/lib/oauthStore";

// GET /api/fhir/bulk-status/:jobId - Bulk Data Access status polling.
// Per spec: 202 + X-Progress while running, 200 + a manifest of output
// file URLs once done. The demo "processes" for a few seconds so the async
// nature is actually visible rather than completing instantly.
export async function GET(req: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const job = await getBulkJob(jobId);
  if (!job) {
    return NextResponse.json(
      { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "not-found", diagnostics: "Unknown export job." }] },
      { status: 404, headers: { "Content-Type": "application/fhir+json" } }
    );
  }

  const elapsedMs = Date.now() - job.createdAt;
  if (job.status === "in-progress" && elapsedMs < 4000) {
    return new NextResponse(null, { status: 202, headers: { "X-Progress": "in-progress" } });
  }

  if (job.status === "in-progress") {
    await saveBulkJob(jobId, { ...job, status: "completed" });
  }

  const origin = new URL(req.url).origin;
  return NextResponse.json({
    transactionTime: new Date(job.createdAt).toISOString(),
    request: `${origin}/api/fhir/$export`,
    requiresAccessToken: true,
    output: [
      { type: "Patient", url: `${origin}/api/fhir/bulk-files/patients.ndjson` },
      { type: "Claim", url: `${origin}/api/fhir/bulk-files/claims.ndjson` },
    ],
    error: [],
  });
}
