import { Redis } from "@upstash/redis";

// Persistence layer for PAS (Prior Authorization Support) records.
//
// Vercel serverless functions do not reliably keep in-memory state between
// invocations - a submit and a follow-up status check can land on different
// warm instances. To make the demo (and any real use) safe, this uses Redis
// (Vercel/Upstash "Storage" integration) when it's configured, and falls back
// to an in-memory Map for local development without any storage set up.
//
// To enable: in the Vercel dashboard, Project -> Storage -> add a Redis
// database (Upstash, via Marketplace). It auto-injects KV_REST_API_URL /
// KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN -
// either naming works here.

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

const REDIS_URL =
  process.env.KV_REST_API_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.UPSTASH_REDIS_REST_KV_REST_API_URL;
const REDIS_TOKEN =
  process.env.KV_REST_API_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.UPSTASH_REDIS_REST_KV_REST_API_TOKEN;

const redis =
  REDIS_URL && REDIS_TOKEN
    ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN })
    : null;

export const persistenceMode = redis ? "redis" : "in-memory (dev fallback)";

// In-memory fallback store - process-local only, used when no Redis is configured.
const memRecords = new Map<string, PasRecord>();
const memCounter = { value: 1000 };

const REDIS_INDEX_KEY = "pas:index";
const redisRecordKey = (id: string) => `pas:record:${id}`;
const REDIS_COUNTER_KEY = "pas:counter";

export async function nextId(prefix: string): Promise<string> {
  if (redis) {
    const n = await redis.incr(REDIS_COUNTER_KEY);
    return `${prefix}-${1000 + n}`;
  }
  memCounter.value += 1;
  return `${prefix}-${memCounter.value}`;
}

export async function saveRecord(record: PasRecord): Promise<PasRecord> {
  if (redis) {
    await redis.set(redisRecordKey(record.id), record);
    await redis.zadd(REDIS_INDEX_KEY, {
      score: new Date(record.createdAt).getTime(),
      member: record.id,
    });
    return record;
  }
  memRecords.set(record.id, record);
  return record;
}

export async function getRecord(id: string): Promise<PasRecord | undefined> {
  if (redis) {
    const record = await redis.get<PasRecord>(redisRecordKey(id));
    return record ?? undefined;
  }
  return memRecords.get(id);
}

export async function listRecords(): Promise<PasRecord[]> {
  if (redis) {
    const ids = await redis.zrange<string[]>(REDIS_INDEX_KEY, 0, -1, {
      rev: true,
    });
    if (!ids.length) return [];
    const records = await Promise.all(
      ids.map((id) => redis!.get<PasRecord>(redisRecordKey(id)))
    );
    return records.filter((r): r is PasRecord => Boolean(r));
  }
  return Array.from(memRecords.values()).sort((a, b) =>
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

/** Manually resolve a pended record - simulates a clinical reviewer completing their review. */
export function resolvePended(
  outcome: "approved" | "denied",
  note: string
): { status: PasStatus; reason: string; disposition: string } {
  if (outcome === "approved") {
    return {
      status: "approved",
      reason: `Clinical pharmacist review complete: ${note}`,
      disposition:
        "Authorization approved following manual review. Authorization number issued; valid for 90 days from issue date.",
    };
  }
  return {
    status: "denied",
    reason: `Clinical pharmacist review complete: ${note}`,
    disposition:
      "Adverse determination issued following manual review. Provider may submit a peer-to-peer review request or an appeal with additional documentation.",
  };
}
