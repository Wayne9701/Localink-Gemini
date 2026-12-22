import fs from "node:fs/promises";
import path from "node:path";
import { profile, validated, scope } from "./gateway.mjs";
const c = validated(
  JSON.parse(await fs.readFile(path.join(profile, "config.json"), "utf8")),
);
const opts = { redirect: "error", signal: AbortSignal.timeout(15000) };
const assert = (b, m) => {
  if (!b) throw Error(m);
};
const metaUrl = new URL(
  "/.well-known/oauth-protected-resource/mcp/v1",
  c.resource,
);
const m = await fetch(metaUrl, opts);
assert(m.ok, "Personal HTTPS not reachable or metadata not served.");
const a = await m.json();
assert(
  a.resource === c.resource &&
    a.authorization_servers?.includes(c.issuer) &&
    a.scopes_supported?.includes(scope),
  "Wrong resource/issuer/scope.",
);
const p = await fetch(c.resource, { method: "POST", ...opts });
assert(
  p.status === 401 && p.headers.get("www-authenticate")?.includes(metaUrl.href),
  "Public MCP must reject anonymous requests and return its metadata URL.",
);
const first = await fetch(
  new URL(".well-known/oauth-authorization-server", c.issuer),
  opts,
);
assert(
  first.ok,
  "Google's first OAuth metadata URL is not 200; fix discovery before connecting.",
);
const auth = await first.json();
assert(
  auth.issuer === c.issuer &&
    auth.response_types_supported?.includes("code") &&
    auth.authorization_endpoint?.startsWith(c.issuer) &&
    auth.token_endpoint?.startsWith(c.issuer),
  "Issuer or OAuth endpoints mismatch.",
);
const oidc = await fetch(
  new URL(".well-known/openid-configuration", c.issuer),
  opts,
);
assert(oidc.ok, "Check Auth0 discovery address.");
const id = await oidc.json();
assert(
  id.issuer === c.issuer &&
    id.jwks_uri === new URL(".well-known/jwks.json", c.issuer).href &&
    id.response_types_supported?.includes("code") &&
    id.code_challenge_methods_supported?.includes("S256"),
  "OIDC metadata incompatible: check issuer/JWKS/code/PKCE.",
);
console.log(
  "PASS: independent HTTPS, protected-resource discovery, anonymous denial, Auth0 discovery/PKCE. Google login and a real file read are NOT yet verified.",
);
