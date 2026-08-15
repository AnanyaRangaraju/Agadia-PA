import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SMART App Launch / § 170.315(g)(10) require the discovery document at
  // "/.well-known/smart-configuration" relative to the FHIR base URL. Our
  // FHIR base is /api/fhir, so it must resolve at /api/fhir/.well-known/...
  // - and some clients also check it at the bare site origin. Both are
  // rewritten to the same route handler rather than using a literal
  // dot-folder in the app directory.
  async rewrites() {
    return [
      { source: "/.well-known/smart-configuration", destination: "/api/smart-configuration" },
      { source: "/api/fhir/.well-known/smart-configuration", destination: "/api/smart-configuration" },
    ];
  },
};

export default nextConfig;
