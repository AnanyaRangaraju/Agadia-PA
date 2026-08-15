import { NextResponse } from "next/server";

// SMART App Launch discovery document - required at
// [fhir-base]/.well-known/smart-configuration by both SMART App Launch and
// § 170.315(g)(10). Also reachable at /.well-known/smart-configuration via a
// rewrite in next.config.ts, since some clients resolve it relative to the
// origin rather than the FHIR base path.
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;

  const config = {
    issuer: `${origin}/api/fhir`,
    authorization_endpoint: `${origin}/api/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "none"],
    introspection_endpoint: `${origin}/api/oauth/introspect`,
    revocation_endpoint: `${origin}/api/oauth/revoke`,
    scopes_supported: [
      "openid",
      "fhirUser",
      "launch",
      "launch/patient",
      "offline_access",
      "patient/Patient.read",
      "patient/Patient.rs",
      "patient/Claim.read",
      "patient/Claim.rs",
      "system/Patient.rs",
      "system/Claim.rs",
    ],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token", "client_credentials"],
    code_challenge_methods_supported: ["S256"],
    capabilities: [
      "launch-standalone",
      "client-public",
      "client-confidential-symmetric",
      "sso-openid-connect",
      "context-standalone-patient",
      "permission-patient",
      "permission-offline",
      "permission-v2",
    ],
  };

  return NextResponse.json(config);
}
