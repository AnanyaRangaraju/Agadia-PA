// Minimal SMART on FHIR (SMART App Launch) client helpers.
// Implements the standard EHR-launch / standalone-launch authorization code + PKCE flow
// against any conformant SMART sandbox (e.g. https://launch.smarthealthit.org).

export interface SmartConfiguration {
  authorization_endpoint: string;
  token_endpoint: string;
  capabilities?: string[];
}

const SESSION_KEY = "smart_session_v1";

export interface SmartSession {
  iss: string;
  clientId: string;
  tokenEndpoint: string;
  authorizationEndpoint: string;
  accessToken?: string;
  refreshToken?: string;
  patient?: string;
  encounter?: string;
  codeVerifier?: string;
  state?: string;
}

export function saveSession(session: SmartSession) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function loadSession(): SmartSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(SESSION_KEY);
  return raw ? (JSON.parse(raw) as SmartSession) : null;
}

export async function discover(iss: string): Promise<SmartConfiguration> {
  const res = await fetch(`${iss}/.well-known/smart-configuration`);
  if (!res.ok) {
    throw new Error(`Failed to discover SMART configuration at ${iss}`);
  }
  return res.json();
}

function base64UrlEncode(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function generatePkcePair() {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const codeVerifier = base64UrlEncode(verifierBytes.buffer);

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = base64UrlEncode(digest);

  return { codeVerifier, codeChallenge };
}

export function randomState() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function buildAuthorizeUrl(params: {
  iss: string;
  launch?: string | null;
  clientId: string;
  redirectUri: string;
  scope: string;
}) {
  const config = await discover(params.iss);
  const { codeVerifier, codeChallenge } = await generatePkcePair();
  const state = randomState();

  const query = new URLSearchParams({
    response_type: "code",
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    scope: params.scope,
    state,
    aud: params.iss,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  if (params.launch) query.set("launch", params.launch);

  saveSession({
    iss: params.iss,
    clientId: params.clientId,
    tokenEndpoint: config.token_endpoint,
    authorizationEndpoint: config.authorization_endpoint,
    codeVerifier,
    state,
  });

  return `${config.authorization_endpoint}?${query.toString()}`;
}

export async function exchangeCodeForToken(params: {
  code: string;
  state: string;
  redirectUri: string;
}) {
  const session = loadSession();
  if (!session) throw new Error("No SMART session in progress");
  if (session.state !== params.state) {
    throw new Error("State mismatch - possible CSRF, aborting token exchange");
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: session.clientId,
    code_verifier: session.codeVerifier || "",
  });

  const res = await fetch(session.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token exchange failed: ${res.status} ${text}`);
  }

  const token = await res.json();
  const updated: SmartSession = {
    ...session,
    accessToken: token.access_token,
    refreshToken: token.refresh_token || session.refreshToken,
    patient: token.patient,
    encounter: token.encounter,
  };
  saveSession(updated);
  return updated;
}

/** Exchanges a stored refresh token for a new access token (and, if rotated, a new refresh token). */
export async function refreshAccessToken(): Promise<SmartSession> {
  const session = loadSession();
  if (!session?.refreshToken) throw new Error("No refresh token in session");

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: session.refreshToken,
  });

  const res = await fetch(session.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Refresh failed: ${res.status} ${text}`);
  }
  const token = await res.json();
  const updated: SmartSession = {
    ...session,
    accessToken: token.access_token,
    refreshToken: token.refresh_token || session.refreshToken,
  };
  saveSession(updated);
  return updated;
}

export async function fhirGet(iss: string, accessToken: string | undefined, path: string) {
  const res = await fetch(`${iss}/${path}`, {
    headers: {
      Accept: "application/fhir+json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`FHIR GET ${path} failed: ${res.status}`);
  }
  return res.json();
}
