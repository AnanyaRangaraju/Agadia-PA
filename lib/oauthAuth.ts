import { NextRequest, NextResponse } from "next/server";
import { getAccessToken, hasScope, AccessTokenData } from "@/lib/oauthStore";

function unauthorized(description: string) {
  return NextResponse.json(
    {
      resourceType: "OperationOutcome",
      issue: [{ severity: "error", code: "security", diagnostics: description }],
    },
    {
      status: 401,
      headers: {
        "Content-Type": "application/fhir+json",
        "WWW-Authenticate": 'Bearer realm="Agadia Hub Services Patient Access API"',
      },
    }
  );
}

/** Validates a SMART-issued bearer token and the scope it needs for this resource/access level. */
export async function requireOAuthScope(
  req: NextRequest,
  resourceType: string,
  access: "read" | "rs" = "read"
): Promise<{ error: NextResponse } | { error: null; token: AccessTokenData }> {
  const header = req.headers.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return { error: unauthorized("Missing bearer token. Complete the SMART on FHIR authorization flow first.") };
  }
  const token = header.slice(7).trim();
  const data = await getAccessToken(token);
  if (!data) {
    return { error: unauthorized("Token is invalid, expired, or has been revoked.") };
  }
  if (!hasScope(data.scope, resourceType, access)) {
    return { error: unauthorized(`Token scope '${data.scope}' does not grant ${access} access to ${resourceType}.`) };
  }
  return { error: null, token: data };
}
