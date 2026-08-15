import { Redis } from "@upstash/redis";
import crypto from "node:crypto";

// Storage for the g(10)-aligned "Patient Access API" OAuth2/SMART layer.
// Separate from lib/store.ts (which holds PAS prior-auth records) and from
// the shared peer key (which only guards system-to-system PAS calls).
//
// This models the pieces § 170.315(g)(10) actually checks for on the
// authorization-server side: short-lived access tokens, longer-lived
// refresh tokens, a revocation path, and single-use authorization codes
// bound to a PKCE code_challenge. Same Redis-or-in-memory dual mode as
// lib/store.ts, for the same reason (Vercel serverless functions don't
// reliably share in-memory state between invocations).

const REDIS_URL =
  process.env.KV_REST_API_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.UPSTASH_REDIS_REST_KV_REST_API_URL;
const REDIS_TOKEN =
  process.env.KV_REST_API_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.UPSTASH_REDIS_REST_KV_REST_API_TOKEN;
const redis = REDIS_URL && REDIS_TOKEN ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN }) : null;

export interface AuthCodeData {
  clientId: string;
  redirectUri: string;
  scope: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  patientId: string;
  launch?: string;
  createdAt: number;
}

export interface AccessTokenData {
  clientId: string;
  scope: string;
  patientId?: string; // absent for system/backend tokens
  grant: "authorization_code" | "refresh_token" | "client_credentials";
  createdAt: number;
  expiresAt: number;
}

export interface RefreshTokenData {
  clientId: string;
  scope: string;
  patientId?: string;
  createdAt: number;
  expiresAt: number;
}

export interface BulkJobData {
  status: "in-progress" | "completed";
  scope: string;
  createdAt: number;
}

const mem = {
  codes: new Map<string, AuthCodeData>(),
  access: new Map<string, AccessTokenData>(),
  refresh: new Map<string, RefreshTokenData>(),
  bulkJobs: new Map<string, BulkJobData>(),
};

export const oauthPersistenceMode = redis ? "redis" : "in-memory (dev fallback)";

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function pkceMatches(codeVerifier: string, codeChallenge: string, method = "S256"): boolean {
  if (method === "plain") return codeVerifier === codeChallenge;
  const digest = crypto.createHash("sha256").update(codeVerifier).digest();
  const computed = digest.toString("base64url");
  return computed === codeChallenge;
}

// ---- Authorization codes (single-use, ~5 min TTL) ----
export async function saveAuthCode(code: string, data: AuthCodeData) {
  if (redis) {
    await redis.set(`oauth:code:${code}`, data, { ex: 300 });
    return;
  }
  mem.codes.set(code, data);
}

export async function consumeAuthCode(code: string): Promise<AuthCodeData | null> {
  if (redis) {
    const data = await redis.get<AuthCodeData>(`oauth:code:${code}`);
    if (!data) return null;
    await redis.del(`oauth:code:${code}`);
    return data;
  }
  const data = mem.codes.get(code);
  if (!data) return null;
  mem.codes.delete(code);
  return data;
}

// ---- Access tokens (1 hour) ----
export async function saveAccessToken(token: string, data: AccessTokenData) {
  const ttlSeconds = Math.max(1, Math.floor((data.expiresAt - Date.now()) / 1000));
  if (redis) {
    await redis.set(`oauth:access:${token}`, data, { ex: ttlSeconds });
    return;
  }
  mem.access.set(token, data);
}

export async function getAccessToken(token: string): Promise<AccessTokenData | null> {
  const data = redis ? await redis.get<AccessTokenData>(`oauth:access:${token}`) : mem.access.get(token) ?? null;
  if (!data) return null;
  if (data.expiresAt < Date.now()) {
    await revokeAccessToken(token);
    return null;
  }
  return data;
}

export async function revokeAccessToken(token: string) {
  if (redis) {
    await redis.del(`oauth:access:${token}`);
    return;
  }
  mem.access.delete(token);
}

// ---- Refresh tokens (90 days, satisfies g(10)'s 3-month minimum) ----
export async function saveRefreshToken(token: string, data: RefreshTokenData) {
  const ttlSeconds = Math.max(1, Math.floor((data.expiresAt - Date.now()) / 1000));
  if (redis) {
    await redis.set(`oauth:refresh:${token}`, data, { ex: ttlSeconds });
    return;
  }
  mem.refresh.set(token, data);
}

export async function getRefreshToken(token: string): Promise<RefreshTokenData | null> {
  const data = redis ? await redis.get<RefreshTokenData>(`oauth:refresh:${token}`) : mem.refresh.get(token) ?? null;
  if (!data) return null;
  if (data.expiresAt < Date.now()) {
    await revokeRefreshToken(token);
    return null;
  }
  return data;
}

export async function revokeRefreshToken(token: string) {
  if (redis) {
    await redis.del(`oauth:refresh:${token}`);
    return;
  }
  mem.refresh.delete(token);
}

// ---- Bulk Data export jobs ----
export async function saveBulkJob(jobId: string, data: BulkJobData) {
  if (redis) {
    await redis.set(`oauth:bulkjob:${jobId}`, data, { ex: 3600 });
    return;
  }
  mem.bulkJobs.set(jobId, data);
}

export async function getBulkJob(jobId: string): Promise<BulkJobData | null> {
  if (redis) return (await redis.get<BulkJobData>(`oauth:bulkjob:${jobId}`)) ?? null;
  return mem.bulkJobs.get(jobId) ?? null;
}

/** True if the token carries any system-level (SMART Backend Services) read/search scope. */
export function hasAnySystemScope(grantedScope: string): boolean {
  return grantedScope
    .split(/\s+/)
    .filter(Boolean)
    .some((t) => {
      const match = t.match(/^system\/(\*|[A-Za-z]+)\.(.+)$/);
      if (!match) return false;
      const rights = match[2];
      return /[rs]/.test(rights) || rights === "read" || rights === "search";
    });
}

/** Loosely checks a granted scope string against a required FHIR resource + access level. */
export function hasScope(
  grantedScope: string,
  resourceType: string,
  access: "read" | "rs" = "read"
): boolean {
  const tokens = grantedScope.split(/\s+/).filter(Boolean);
  return tokens.some((t) => {
    const match = t.match(/^(patient|user|system)\/(\*|[A-Za-z]+)\.(.+)$/);
    if (!match) return false;
    const [, , resource, rights] = match;
    if (resource !== "*" && resource !== resourceType) return false;
    if (access === "rs") return /[rs]/.test(rights) || rights === "read" || rights === "search";
    return /r/.test(rights) || rights === "read";
  });
}
