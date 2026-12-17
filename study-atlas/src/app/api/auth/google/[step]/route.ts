import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { completeGoogleSignIn } from "@/lib/auth";
import { createSupabaseAnonClient, getSiteUrl, googleEnabled } from "@/lib/supabase";

const verifier = "atlas_google_pkce";
const path = "/api/auth/google";

export async function GET(request: Request, {params}: RouteContext<"/api/auth/google/[step]">) {
  const {step} = await params;
  if (!googleEnabled() || !["start", "callback"].includes(step)) {
    return new NextResponse(null, {status: 404});
  }
  const jar = await cookies();
  const options = {path, httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production"};
  // Only the short-lived verifier crosses requests. Sessions use the existing HTTP-only cookies.
  const client = createSupabaseAnonClient({
    getItem: key => key.endsWith("-code-verifier") ? jar.get(verifier)?.value ?? null : null,
    setItem(key, value) {
      if (key.endsWith("-code-verifier")) jar.set(verifier, value, {...options, maxAge: 600});
    },
    removeItem(key) {
      if (key.endsWith("-code-verifier")) jar.set(verifier, "", {...options, maxAge: 0});
    },
  });
  const redirect = (to: string) => NextResponse.redirect(new URL(to, getSiteUrl()), {
    status: 303, headers: {"Cache-Control":"no-store","Referrer-Policy":"no-referrer"},
  });
  try {
    if (client && step === "start") {
      const {data,error} = await client.auth.signInWithOAuth({
        provider: "google",
        options: {redirectTo: new URL(path+"/callback",getSiteUrl()).href, skipBrowserRedirect: true},
      });
      if (!error && data.url) return redirect(data.url);
    }
    const code = new URL(request.url).searchParams.get("code");
    if (client && step === "callback" && code && jar.get(verifier)?.value) {
      const {data,error} = await client.auth.exchangeCodeForSession(code);
      if (!error && data.user && data.session) {
        return redirect(await completeGoogleSignIn(data.user, data.session));
      }
    }
  } catch {
    // Keep provider details and authorization codes out of the redirect.
  }
  jar.set(verifier, "", {...options,maxAge:0});
  return redirect("/account?google=retry");
}
