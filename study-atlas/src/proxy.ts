import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isFolioPreview } from "@/lib/folio-preview";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const isDemo = isFolioPreview();
  const devScriptPolicy = development ? " 'unsafe-eval'" : "";
  const supabaseURL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const loopback = development && /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(supabaseURL)
    ? " " + supabaseURL
    : "";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devScriptPolicy}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    isDemo ? "connect-src 'self'" : `connect-src 'self' https://*.supabase.co https://api.resend.com https://www.googleapis.com https://oauth2.googleapis.com https://www.google.com https://generativelanguage.googleapis.com https://openrouter.ai https://api.groq.com https://*.sentry.io https://*.ingest.sentry.io${loopback}`,
    "worker-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", policy);
  requestHeaders.set("x-nonce", nonce);

  if (isDemo && (request.nextUrl.pathname === "/" || request.nextUrl.pathname === "/account")) {
    return NextResponse.redirect(new URL("/folio-preview", request.url));
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (isDemo && request.nextUrl.pathname.startsWith("/folio-preview")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: "/((?!_next/static/|_next/image|_vercel/|favicon\\.ico$).*)",
};
