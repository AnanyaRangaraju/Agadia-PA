import { NextRequest, NextResponse } from "next/server";
import { getAccessToken } from "@/lib/oauthStore";

// RFC 7662 token introspection - required by § 170.315(g)(10) so a resource
// server (or the authorization server's own resource endpoints) can check
// whether a token is still active without holding all token state itself.
export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  const params = contentType.includes("application/x-www-form-urlencoded")
    ? new URLSearchParams(await req.text())
    : new URLSearchParams((await req.json().catch(() => ({}))) as Record<string, string>);

  const token = params.get("token") || "";
  const data = await getAccessToken(token);

  if (!data) {
    return NextResponse.json({ active: false });
  }

  return NextResponse.json({
    active: true,
    scope: data.scope,
    client_id: data.clientId,
    token_type: "Bearer",
    exp: Math.floor(data.expiresAt / 1000),
    iat: Math.floor(data.createdAt / 1000),
    ...(data.patientId ? { patient: data.patientId } : {}),
  });
}
