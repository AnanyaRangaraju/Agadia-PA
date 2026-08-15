import { NextRequest, NextResponse } from "next/server";
import {
  consumeAuthCode,
  pkceMatches,
  randomToken,
  saveAccessToken,
  saveRefreshToken,
  getRefreshToken,
  revokeRefreshToken,
} from "@/lib/oauthStore";
import { DEMO_BACKEND_CLIENT_ID, getConfiguredBackendSecret } from "@/lib/peerKey";

const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days - g(10) requires >= 3 months

function tokenResponse(opts: {
  accessToken: string;
  scope: string;
  patientId?: string;
  refreshToken?: string;
}) {
  return NextResponse.json({
    access_token: opts.accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_TTL_MS / 1000,
    scope: opts.scope,
    ...(opts.patientId ? { patient: opts.patientId } : {}),
    ...(opts.refreshToken ? { refresh_token: opts.refreshToken } : {}),
  });
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status });
}

// POST /api/oauth/token - SMART App Launch token endpoint.
// Supports:
//  - grant_type=authorization_code (+ PKCE code_verifier) - standalone patient launch
//  - grant_type=refresh_token - g(10) requires refresh tokens valid >= 3 months
//  - grant_type=client_credentials - SMART Backend Services, used for Bulk Data / population services
export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  let params: URLSearchParams;
  if (contentType.includes("application/x-www-form-urlencoded")) {
    params = new URLSearchParams(await req.text());
  } else {
    const body = await req.json().catch(() => ({}));
    params = new URLSearchParams(body as Record<string, string>);
  }

  const grantType = params.get("grant_type");

  if (grantType === "authorization_code") {
    const code = params.get("code") || "";
    const codeVerifier = params.get("code_verifier") || "";
    const data = await consumeAuthCode(code);
    if (!data) return oauthError("invalid_grant", "Unknown or already-used authorization code");

    if (data.codeChallenge) {
      if (!codeVerifier || !pkceMatches(codeVerifier, data.codeChallenge, data.codeChallengeMethod)) {
        return oauthError("invalid_grant", "PKCE code_verifier did not match code_challenge");
      }
    }

    const accessToken = randomToken();
    const refreshToken = randomToken();
    const now = Date.now();

    await saveAccessToken(accessToken, {
      clientId: data.clientId,
      scope: data.scope,
      patientId: data.patientId,
      grant: "authorization_code",
      createdAt: now,
      expiresAt: now + ACCESS_TOKEN_TTL_MS,
    });

    if (data.scope.includes("offline_access")) {
      await saveRefreshToken(refreshToken, {
        clientId: data.clientId,
        scope: data.scope,
        patientId: data.patientId,
        createdAt: now,
        expiresAt: now + REFRESH_TOKEN_TTL_MS,
      });
    }

    return tokenResponse({
      accessToken,
      scope: data.scope,
      patientId: data.patientId,
      refreshToken: data.scope.includes("offline_access") ? refreshToken : undefined,
    });
  }

  if (grantType === "refresh_token") {
    const refreshToken = params.get("refresh_token") || "";
    const data = await getRefreshToken(refreshToken);
    if (!data) return oauthError("invalid_grant", "Unknown or expired refresh token");

    const accessToken = randomToken();
    const now = Date.now();
    await saveAccessToken(accessToken, {
      clientId: data.clientId,
      scope: data.scope,
      patientId: data.patientId,
      grant: "refresh_token",
      createdAt: now,
      expiresAt: now + ACCESS_TOKEN_TTL_MS,
    });

    // Rotate the refresh token (best practice, and demonstrates it isn't a static bearer secret).
    await revokeRefreshToken(refreshToken);
    const newRefreshToken = randomToken();
    await saveRefreshToken(newRefreshToken, {
      ...data,
      createdAt: now,
      expiresAt: now + REFRESH_TOKEN_TTL_MS,
    });

    return tokenResponse({
      accessToken,
      scope: data.scope,
      patientId: data.patientId,
      refreshToken: newRefreshToken,
    });
  }

  if (grantType === "client_credentials") {
    const authHeader = req.headers.get("authorization") || "";
    let clientId = params.get("client_id") || "";
    let clientSecret = params.get("client_secret") || "";
    if (authHeader.toLowerCase().startsWith("basic ")) {
      const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
      const [id, secret] = decoded.split(":");
      clientId = clientId || id;
      clientSecret = clientSecret || secret;
    }

    if (clientId !== DEMO_BACKEND_CLIENT_ID || clientSecret !== getConfiguredBackendSecret()) {
      return oauthError("invalid_client", "Unknown backend client or client secret", 401);
    }

    const requestedScope = params.get("scope") || "system/Patient.rs system/Claim.rs";
    const accessToken = randomToken();
    const now = Date.now();
    await saveAccessToken(accessToken, {
      clientId,
      scope: requestedScope,
      grant: "client_credentials",
      createdAt: now,
      expiresAt: now + ACCESS_TOKEN_TTL_MS,
    });

    return tokenResponse({ accessToken, scope: requestedScope });
  }

  return oauthError("unsupported_grant_type", `grant_type '${grantType}' is not supported`);
}
