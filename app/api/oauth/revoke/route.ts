import { NextRequest, NextResponse } from "next/server";
import { revokeAccessToken, revokeRefreshToken } from "@/lib/oauthStore";

// RFC 7009 token revocation. g(10) requires a patient be able to revoke an
// app's access and have it take effect within 1 hour - this takes effect
// immediately, which trivially satisfies that bound.
export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  const params = contentType.includes("application/x-www-form-urlencoded")
    ? new URLSearchParams(await req.text())
    : new URLSearchParams((await req.json().catch(() => ({}))) as Record<string, string>);

  const token = params.get("token") || "";
  if (!token) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  // Per RFC 7009, try both token types since the caller doesn't have to say which.
  await revokeAccessToken(token);
  await revokeRefreshToken(token);

  return new NextResponse(null, { status: 200 });
}
