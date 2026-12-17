import { createHash } from "node:crypto";

// Synthetic provider for the loopback test server only. No outbound email or Google calls.
export function authFixture(id) {
  const user = { id, email: "student@example.test", user_metadata: {}, created_at: new Date().toISOString() };
  let password, challenge, pending;
  function session() {
    const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
    const exp = Math.floor(Date.now()/1000)+3600;
    return { user, access_token: [encode({alg:"HS256"}),encode({exp,sub:id}),"dGVzdA"].join("."),
      refresh_token: "fixture-refresh", expires_in: 3600, token_type: "bearer" };
  }
  return (url, request, response, json, body) => {
    const path = url.pathname.slice("/auth/v1/".length);
    const input = JSON.parse(body.toString() || "{}");
    const fail = () => json({message:"Invalid or expired code"},400);
    if (path === "signup") {
      password = input.password;
      user.email = input.email;
      user.user_metadata = input.data;
      pending = "signup";
      return json(user);
    }
    if (path === "resend" || path === "recover") {
      pending = path === "resend" ? "signup" : "recovery";
      return json({});
    }
    if (path === "verify") {
      if (input.email !== user.email || input.token !== "123456" || input.type !== pending) return fail();
      pending = null;
      return json(session());
    }
    if (path === "authorize" && url.searchParams.get("provider") === "google") {
      challenge = url.searchParams.get("code_challenge");
      const callback = new URL(url.searchParams.get("redirect_to"));
      if (callback.hostname !== "127.0.0.1") return fail();
      callback.searchParams.set("code","test-code");
      response.writeHead(302,{Location:callback.href});
      return response.end();
    }
    if (path === "token") {
      if (url.searchParams.get("grant_type") === "pkce") {
        if (!challenge || input.auth_code !== "test-code" ||
          createHash("sha256").update(input.code_verifier).digest("base64url") !== challenge) return fail();
        challenge = null;
        user.app_metadata = {provider:"google"};
        return json(session());
      }
      if (input.email !== user.email || !password || input.password !== password || pending === "signup") return fail();
      return json(session());
    }
    if (path === "user" || path === "admin/users/"+id) {
      if (input.password) password = input.password;
      Object.assign(user.user_metadata, input.user_metadata);
      return json(user);
    }
    if (path === "logout") return json({});
    return fail();
  };
}
