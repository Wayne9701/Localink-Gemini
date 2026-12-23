import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { SignJWT, generateKeyPair } from "jose";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { workspace, gateway, validated, verifier } from "./gateway.mjs";
if (!process.argv[2])
  throw Error("Pass vendor/build after node build-core.mjs");
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "localink-personal-test-"));
let server, client;
try {
  const c = validated({
    resource: "https://personal.sample.org/mcp/v1",
    issuer: "https://login.sample.org/",
    ownerSubject: "sample-owner",
    clientId: "sample-client",
    port: 47631,
  });
  assert.throws(() => validated({ ...c, resource: "http://localhost/mcp/v1" }));
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const sign = (sub, clientId, audience = c.resource) =>
    new SignJWT({ azp: clientId, scope: "localink:read" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setSubject(sub)
      .setIssuer(c.issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime("4m")
      .sign(privateKey);
  const token = await sign(c.ownerSubject, c.clientId);
  const verify = verifier(c, publicKey);
  assert.equal(await verify("Bearer " + token), true);
  assert.equal(await verify("Bearer " + token, "localink:write"), false);
  assert.equal(
    await verify("Bearer " + (await sign("different-owner", c.clientId))),
    false,
  );
  assert.equal(
    await verify("Bearer " + (await sign(c.ownerSubject, "different-client"))),
    false,
  );
  assert.equal(
    await verify(
      "Bearer " + (await sign(c.ownerSubject, c.clientId, c.issuer)),
    ),
    false,
  );
  await fs.mkdir(path.join(tmp, "Shared"));
  await fs.writeFile(
    path.join(tmp, "Shared", "sample.txt"),
    "SAMPLE-personal-only\n",
  );
  const make = await workspace(path.resolve(process.argv[2]), tmp);
  server = gateway(c, make, verify);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port,
    url = new URL("/mcp/v1", origin);
  assert.equal((await fetch(url, { method: "POST" })).status, 401);
  assert.equal(
    (
      await (
        await fetch(origin + "/.well-known/oauth-protected-resource/mcp/v1")
      ).json()
    ).resource,
    c.resource,
  );
  const init = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "content-type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "Gemini-compatibility-test", version: "1" },
      },
    }),
  });
  assert.equal(init.status, 200);
  assert.equal((await init.json()).result.protocolVersion, "2025-11-25");
  client = new Client({ name: "test-only", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );
  const catalog = await client.listTools();
  assert.deepEqual(catalog.tools.map((t) => t.name).sort(), [
    "localink_health",
    "localink_list",
    "localink_read",
  ]);
  assert.ok(catalog.tools.every((t) => t.annotations.readOnlyHint === true));
  assert.match(
    (await client.callTool({ name: "localink_list", arguments: {} })).content[0]
      .text,
    /sample.txt/,
  );
  assert.match(
    (
      await client.callTool({
        name: "localink_read",
        arguments: { relativePath: "sample.txt" },
      })
    ).content[0].text,
    /SAMPLE-personal-only/,
  );
  console.log(
    "PASS: synthetic identity, owner/client/audience isolation, anonymous 401, metadata, Gemini 2025-11-25 handshake, exact read-only tools, private fixture list/read.",
  );
} finally {
  if (client) await client.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
  await fs.rm(tmp, { recursive: true, force: true });
}
