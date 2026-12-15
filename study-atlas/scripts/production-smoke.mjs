import assert from "node:assert/strict";

for (const [path, title] of [["/account", "Account Access"], ["/privacy", "Privacy Policy"]]) {
  const response = await fetch("https://studyatlas.online" + path, {
    redirect: "error", signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.ok(html.match(/<title[^>]*>(.*?)<\/title>/i)?.[1].includes(title), path);
  console.log("OK", path, title);
}
