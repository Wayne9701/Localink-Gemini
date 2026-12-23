// Full protocol integration; no real identities, business data, or production endpoints.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SignJWT, generateKeyPair } from "jose";
import { workspace, validated, gateway, verifier } from "./gateway.mjs";
import { registry, inspect, decision, hash } from "./bridge.mjs";
import { fixtureHttp } from "./mock-provider.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)),
  tmp = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), "localink-registry-test-")),
  );
const roots = [],
  clients = [],
  servers = [];
const unpack = (r) => r.content[0].text;
try {
  for (let i = 0; i < 2; i++) {
    const root = path.join(tmp, "person" + i);
    await fs.mkdir(path.join(root, "Shared"), { recursive: true, mode: 0o700 });
    roots.push(root);
  }
  const [root, second] = roots,
    file = path.join(tmp, "fixture.txt");
  await fs.writeFile(file, "first sample");
  const script = await fs.realpath(path.join(here, "mock-provider.mjs"));
  const http = await fixtureHttp(file);
  servers.push(http);
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const provider = {
    id: "sample",
    connection: {
      type: "node-stdio",
      entry: script,
      sha256: hash(await fs.readFile(script)),
      args: [file],
    },
    tools: [],
  };
  const localHttp = {
    id: "local_http",
    connection: {
      type: "http",
      url: "http://127.0.0.1:" + http.address().port + "/mcp",
    },
    tools: [],
  };
  const schema = await inspect(provider),
    sd = (n) => schema.find((x) => x.name === n).schemaHash;
  const read = {
    name: "read_one",
    alias: "sample_read",
    description: "Read explicitly approved sample",
    mode: "read",
    schemaHash: sd("read_one"),
    fixed: { key: "demo" },
    inputs: {},
  };
  const write = {
    name: "save_one",
    alias: "sample_write",
    description: "Request sample write",
    mode: "write",
    schemaHash: sd("save_one"),
    fixed: {},
    inputs: { text: { kind: "text", max: 64 } },
  };
  provider.tools.push(read, write);
  localHttp.tools.push({ ...read, alias: "http_read" });
  const settings = {
    version: 1,
    workspaceWrites: true,
    providers: [provider, localHttp],
  };
  const conf = path.join(root, "providers.json"),
    update = () =>
      fs.writeFile(conf, JSON.stringify(settings), { mode: 0o600 });
  await update();
  const checked = await registry(root);
  assert.equal(checked.providers.length, 2);
  const c = validated({
    issuer: "https://login.sample.org/",
    resource: "https://personal.sample.org/mcp/v1",
    clientId: "sample-client",
    ownerSubject: "sample-owner",
    port: 47631,
    allowWriteScope: true,
  });
  const { privateKey, publicKey } = await generateKeyPair("RS256"),
    sign = (scopes) =>
      new SignJWT({ azp: c.clientId, scope: scopes })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(c.issuer)
        .setSubject(c.ownerSubject)
        .setAudience(c.resource)
        .setIssuedAt()
        .setExpirationTime("4m")
        .sign(privateKey);
  const listen = async (dir, config = c) => {
    const make = await workspace(path.join(here, "vendor/build"), dir),
      h = gateway(config, make, verifier(config, publicKey));
    servers.push(h);
    h.listen(0, "127.0.0.1");
    await once(h, "listening");
    return new URL("/mcp/v1", "http://127.0.0.1:" + h.address().port);
  };
  const endpoint = await listen(root);
  const conn = async (url, scopes) => {
    const cl = new Client({ name: "gemini-protocol-test", version: "1" });
    clients.push(cl);
    await cl.connect(
      new StreamableHTTPClientTransport(url, {
        requestInit: {
          headers: { Authorization: "Bearer " + (await sign(scopes)) },
        },
      }),
    );
    return cl;
  };
  const ro = await conn(endpoint, "localink:read"),
    rw = await conn(endpoint, "localink:read localink:write");
  const names = async (cl) => (await cl.listTools()).tools.map((t) => t.name);
  assert.ok(!(await names(ro)).includes("localink_save"));
  assert.ok(!(await names(ro)).includes("localink_ext_sample_write"));
  assert.ok((await names(rw)).includes("localink_save"));
  const call = (cl, name, args = {}) => cl.callTool({ name, arguments: args });
  const denied = async (fn) => {
    try {
      assert.equal((await fn()).isError, true);
    } catch (e) {
      if (!/Unknown tool|not found|Invalid params|MCP error/i.test(e.message))
        throw e;
    }
  };
  assert.equal(
    unpack(await call(ro, "localink_ext_sample_read")),
    "demo:first sample",
  );
  assert.equal(
    unpack(await call(ro, "localink_ext_http_read")),
    "demo:first sample",
  );
  await denied(() =>
    call(ro, "localink_ext_sample_write", { text: "unauthorized" }),
  );
  const req = async (name, args) => {
    const ret = unpack(await call(rw, name, args));
    assert.match(ret, /PENDING LOCAL OWNER/);
    return ret.split(" ").at(-1);
  };
  const approve = async (id) => {
    const x = await decision(root, id);
    await assert.rejects(decision(root, id, "wrong"));
    return await decision(root, id, x.fingerprint);
  };
  let id = await req("localink_ext_sample_write", { text: "approved value" });
  assert.equal(await fs.readFile(file, "utf8"), "first sample");
  await approve(id);
  assert.equal(
    unpack(await call(rw, "localink_ext_sample_read")),
    "demo:approved value",
  );
  await assert.rejects(decision(root, id));
  id = await req("localink_save", {
    name: "result.txt",
    text: "new note",
    expected: "NEW",
  });
  await assert.rejects(fs.stat(path.join(root, "Shared", "result.txt")));
  await approve(id);
  let receipt = JSON.parse(
    unpack(await call(rw, "localink_read", { relativePath: "result.txt" })),
  );
  assert.equal(receipt.text, "new note");
  id = await req("localink_save", {
    name: "result.txt",
    text: "revised note",
    expected: receipt.sha256,
  });
  await approve(id);
  assert.equal(
    JSON.parse(
      unpack(await call(rw, "localink_read", { relativePath: "result.txt" })),
    ).text,
    "revised note",
  );
  const other = await conn(
    await listen(second),
    "localink:read localink:write",
  );
  assert.deepEqual((await names(other)).sort(), [
    "localink_health",
    "localink_list",
    "localink_read",
  ]);
  await denied(() =>
    call(other, "localink_read", { relativePath: "result.txt" }),
  );
  const off = await conn(
    await listen(root, { ...c, allowWriteScope: false }),
    "localink:read localink:write",
  );
  assert.ok(!(await names(off)).includes("localink_save"));
  read.schemaHash = "0".repeat(64);
  await update();
  await denied(() => call(rw, "localink_ext_sample_read"));
  read.schemaHash = sd("read_one");
  await update();
  id = await req("localink_ext_sample_write", { text: "revoked" });
  provider.tools.pop();
  await update();
  await assert.rejects(decision(root, id));
  assert.equal(await fs.readFile(file, "utf8"), "approved value");
  console.log(
    "PASS: SDK stdio + loopback HTTP discovery→approved tool→result; schema pin; owner/scope gates; pending local review; no replay; workspace create/edit/readback; second profile isolation; immediate registry revocation.",
  );
} finally {
  for (const c of clients) await c.close().catch(() => {});
  for (const h of servers) {
    h.closeAllConnections();
    await new Promise((r) => h.close(r));
  }
  await fs.rm(tmp, { recursive: true, force: true });
}
