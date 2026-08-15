import { NextRequest, NextResponse } from "next/server";
import { saveAuthCode, randomToken } from "@/lib/oauthStore";
import { DEMO_PATIENT } from "@/lib/uscore";

// SMART App Launch authorization endpoint (standalone patient launch).
// A real authorization server would authenticate the patient (login) and
// show a real consent UI listing exactly what's being shared. This demo
// renders a single-patient consent screen (the same demo patient used
// throughout the app) and auto-approves on click - the code + PKCE + token
// exchange that follows is real, only the "who is logging in" step is
// simplified.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const responseType = searchParams.get("response_type");
  const clientId = searchParams.get("client_id") || "";
  const redirectUri = searchParams.get("redirect_uri") || "";
  const scope = searchParams.get("scope") || "";
  const state = searchParams.get("state") || "";
  const codeChallenge = searchParams.get("code_challenge") || "";
  const codeChallengeMethod = searchParams.get("code_challenge_method") || "S256";
  const launch = searchParams.get("launch") || "";

  if (responseType !== "code" || !redirectUri) {
    return NextResponse.json(
      { error: "invalid_request", error_description: "response_type=code and redirect_uri are required" },
      { status: 400 }
    );
  }

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Authorize access - Agadia Hub Services</title>
<style>
  body { font-family: system-ui, sans-serif; background: #F7F9FC; color: #26364D; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
  .card { background: white; border: 1px solid #E1E7EF; border-radius: 12px; padding: 28px; max-width: 420px; box-shadow: 0 1px 2px rgba(0,0,0,0.04); }
  .brand { display:flex; align-items:center; gap:8px; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: #5B6B84; font-weight: 700; margin-bottom: 14px;}
  .brand span.bar { display:inline-block; width:16px; height:3px; background:#F8C92B; }
  h1 { font-size: 18px; margin: 0 0 6px; }
  p.sub { color: #5B6B84; font-size: 14px; margin: 0 0 18px; }
  .patient { background: #F1F4F9; border: 1px solid #E1E7EF; border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; font-size: 14px; }
  ul { margin: 0 0 22px; padding-left: 18px; font-size: 14px; color: #3B4D69; }
  li { margin-bottom: 4px; }
  .row { display: flex; gap: 10px; }
  button { flex: 1; padding: 10px 14px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; border: none; }
  .approve { background: #F8C92B; color: #26364D; }
  .deny { background: #EDF1F6; color: #26364D; }
</style>
</head><body>
  <div class="card">
    <div class="brand"><span class="bar"></span>Agadia Hub Services - Patient Access</div>
    <h1>"${clientId}" is requesting access</h1>
    <p class="sub">Review what this app would be able to see, then approve or deny.</p>
    <div class="patient"><strong>${DEMO_PATIENT.givenName} ${DEMO_PATIENT.familyName}</strong><br/>DOB ${DEMO_PATIENT.birthDate}</div>
    <ul>
      ${scope.split(/\s+/).filter(Boolean).map((s) => `<li><code>${s}</code></li>`).join("\n      ")}
    </ul>
    <form method="POST">
      <input type="hidden" name="client_id" value="${clientId}" />
      <input type="hidden" name="redirect_uri" value="${redirectUri}" />
      <input type="hidden" name="scope" value="${scope}" />
      <input type="hidden" name="state" value="${state}" />
      <input type="hidden" name="code_challenge" value="${codeChallenge}" />
      <input type="hidden" name="code_challenge_method" value="${codeChallengeMethod}" />
      <input type="hidden" name="launch" value="${launch}" />
      <div class="row">
        <button class="deny" formaction="?deny=1">Deny</button>
        <button class="approve" type="submit">Approve access</button>
      </div>
    </form>
  </div>
</body></html>`;

  return new NextResponse(html, { headers: { "Content-Type": "text/html" } });
}

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const form = await req.formData();
  const redirectUri = String(form.get("redirect_uri") || "");
  const state = String(form.get("state") || "");

  if (searchParams.get("deny")) {
    const url = new URL(redirectUri);
    url.searchParams.set("error", "access_denied");
    if (state) url.searchParams.set("state", state);
    return NextResponse.redirect(url.toString(), 303);
  }

  const clientId = String(form.get("client_id") || "");
  const scope = String(form.get("scope") || "");
  const codeChallenge = String(form.get("code_challenge") || "");
  const codeChallengeMethod = String(form.get("code_challenge_method") || "S256");
  const launch = String(form.get("launch") || "");

  const code = randomToken(24);
  await saveAuthCode(code, {
    clientId,
    redirectUri,
    scope,
    codeChallenge,
    codeChallengeMethod,
    patientId: DEMO_PATIENT.id,
    launch,
    createdAt: Date.now(),
  });

  const url = new URL(redirectUri);
  url.searchParams.set("code", code);
  if (state) url.searchParams.set("state", state);
  return NextResponse.redirect(url.toString(), 303);
}
