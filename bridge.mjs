// Local owner-managed registry. No remotely accessible registration, shells or URL parameter.
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
export const hash = (s) => createHash("sha256").update(s).digest("hex");
const plain = (x) => !!x && typeof x === "object" && !Array.isArray(x);
function canonical(x) {
  return plain(x)
    ? Object.fromEntries(
        Object.keys(x)
          .sort()
          .map((k) => [k, canonical(x[k])]),
      )
    : Array.isArray(x)
      ? x.map(canonical)
      : x;
}
export const digest = (x) => hash(JSON.stringify(canonical(x)));
const ident = /^[a-z][a-z0-9_]{0,30}$/,
  upstream = /^[A-Za-z0-9._-]{1,120}$/;
const invalid = () => {
  throw Error(
    "Invalid owner configuration or approval; no operation performed.",
  );
};
const check = (x, ks) => {
  if (!plain(x) || Object.keys(x).some((k) => !ks.includes(k))) invalid();
};
const protectedFile = async (p) => {
  const s = await fs.lstat(p);
  if (
    !s.isFile() ||
    s.uid !== process.getuid() ||
    s.mode & 0o077 ||
    s.size > 131072 ||
    s.nlink !== 1
  )
    invalid();
  return JSON.parse(await fs.readFile(p, "utf8"));
};
const benign = (s) =>
  typeof s === "string" && s.length <= 1024 && !/[\u0000-\u001f]/.test(s);
export async function registry(root) {
  const s = await fs.lstat(root);
  if (!s.isDirectory() || s.uid !== process.getuid() || s.mode & 0o077)
    invalid();
  let r;
  try {
    r = await protectedFile(path.join(root, "providers.json"));
  } catch (e) {
    if (e.code === "ENOENT")
      return { version: 1, workspaceWrites: false, providers: [] };
    throw e;
  }
  check(r, ["version", "workspaceWrites", "providers"]);
  if (
    r.version !== 1 ||
    typeof r.workspaceWrites !== "boolean" ||
    !Array.isArray(r.providers) ||
    r.providers.length > 12
  )
    invalid();
  const aliases = new Set(),
    ids = new Set();
  for (const p of r.providers) {
    check(p, ["id", "connection", "tools"]);
    if (
      !ident.test(p.id) ||
      ids.has(p.id) ||
      !Array.isArray(p.tools) ||
      p.tools.length > 20
    )
      invalid();
    ids.add(p.id);
    const c = p.connection;
    if (c?.type === "http") {
      check(c, ["type", "url"]);
      const u = new URL(c.url);
      if (
        u.protocol !== "http:" ||
        u.hostname !== "127.0.0.1" ||
        !u.port ||
        u.username ||
        u.password ||
        u.hash ||
        u.search ||
        !/^\/[a-zA-Z0-9/_-]{0,80}$/.test(u.pathname) ||
        u.href !== c.url
      )
        invalid();
    } else if (
      ["node-stdio", "python-stdio", "native-stdio"].includes(c?.type)
    ) {
      check(c, [
        "type",
        "entry",
        "sha256",
        "args",
        ...(c.type === "python-stdio" ? ["interpreter"] : []),
      ]);
      if (
        c.type === "python-stdio" &&
        (!path.isAbsolute(c.interpreter) ||
          !/^python3(?:\.\d+)*$/.test(path.basename(c.interpreter)))
      )
        invalid();
      if (
        !path.isAbsolute(c.entry) ||
        !(c.type === "node-stdio"
          ? [".mjs", ".cjs", ".js"].includes(path.extname(c.entry))
          : c.type === "python-stdio"
            ? c.entry.endsWith(".py")
            : /^(?:toolbox|mcp-toolbox|mcp-server-[a-z0-9-]+)$/.test(
                path.basename(c.entry),
              )) ||
        !/^[a-f0-9]{64}$/.test(c.sha256) ||
        !Array.isArray(c.args) ||
        c.args.length > 12 ||
        !c.args.every(benign)
      )
        invalid();
    } else invalid();
    for (const t of p.tools) {
      check(t, [
        "alias",
        "name",
        "schemaHash",
        "mode",
        "fixed",
        "inputs",
        "description",
      ]);
      if (
        !ident.test(t.alias) ||
        aliases.has(t.alias) ||
        !upstream.test(t.name) ||
        !/^[a-f0-9]{64}$/.test(t.schemaHash) ||
        !["read", "write"].includes(t.mode) ||
        !benign(t.description) ||
        !plain(t.fixed) ||
        !plain(t.inputs) ||
        Object.keys(t.inputs).length > 12 ||
        JSON.stringify(t.fixed).length > 16384 ||
        /(?:access_token|refresh_token|client_secret|api_key|authorization|password)["\x27]?\s*:/i.test(
          JSON.stringify({ ...t.fixed, ...t.inputs }),
        )
      )
        invalid();
      for (const k of [...Object.keys(t.fixed), ...Object.keys(t.inputs)])
        if (
          !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(k) ||
          ["constructor", "prototype", "__proto__"].includes(k)
        )
          invalid();
      if (Object.keys(t.inputs).some((k) => Object.hasOwn(t.fixed, k)))
        invalid();
      shape(t);
      aliases.add(t.alias);
    }
  }
  if (aliases.size > 48) invalid();
  return r;
}
function shape(t) {
  const o = {};
  for (const [k, v] of Object.entries(t.inputs)) {
    if (v?.kind === "enum") {
      check(v, ["kind", "values"]);
      if (
        !Array.isArray(v.values) ||
        !v.values.length ||
        v.values.length > 60 ||
        !v.values.every(benign)
      )
        invalid();
      o[k] = z.enum(v.values);
    } else if (v?.kind === "int") {
      check(v, ["kind", "min", "max"]);
      if (
        !Number.isSafeInteger(v.min) ||
        !Number.isSafeInteger(v.max) ||
        v.max < v.min
      )
        invalid();
      o[k] = z.number().int().min(v.min).max(v.max);
    } else if (v?.kind === "text" && t.mode === "write") {
      check(v, ["kind", "max"]);
      if (!Number.isInteger(v.max) || v.max < 1 || v.max > 4096) invalid();
      o[k] = z.string().max(v.max);
    } else invalid();
  }
  return o;
}
async function open(p) {
  const c = p.connection;
  let tr;
  if (c.type === "http") {
    const dest = new URL(c.url);
    tr = new StreamableHTTPClientTransport(dest, {
      fetch: async (input, init) => {
        const raw = input instanceof Request ? input.url : input.toString();
        if (new URL(raw).href !== dest.href) invalid();
        return fetch(input, { ...init, redirect: "error" });
      },
    });
  } else {
    const real = await fs.realpath(c.entry),
      st = await fs.stat(real);
    if (
      real !== c.entry ||
      !st.isFile() ||
      st.size > 256 * 1024 * 1024 ||
      st.mode & 0o022 ||
      hash(await fs.readFile(real)) !== c.sha256
    )
      invalid();
    if (c.type === "native-stdio") {
      const h = await fs.open(real, "r");
      try {
        const b = Buffer.alloc(4);
        await h.read(b, 0, 4, 0);
        if (
          ![
            "cffaedfe",
            "feedfacf",
            "cafebabe",
            "bebafeca",
            "cafebabf",
            "bfbafeca",
          ].includes(b.toString("hex"))
        )
          invalid();
      } finally {
        await h.close();
      }
    }
    tr = new StdioClientTransport({
      command:
        c.type === "native-stdio"
          ? real
          : c.type === "python-stdio"
            ? c.interpreter
            : process.execPath,
      args:
        c.type === "native-stdio"
          ? c.args
          : c.type === "python-stdio"
            ? ["-I", real, ...c.args]
            : [real, ...c.args],
      cwd: path.dirname(real),
      stderr: "ignore",
      env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin" },
    });
  }
  const cl = new Client({ name: "localink-personal-bridge", version: "0.2.0" });
  try {
    await cl.connect(tr, { timeout: 7000 });
    return cl;
  } catch (e) {
    await tr.close().catch(() => {});
    throw Error(
      "Provider connection failed; check the local process/identity.",
    );
  }
}
const signature = (t) =>
  digest({
    name: t.name,
    description: t.description ?? "",
    inputSchema: t.inputSchema,
    outputSchema: t.outputSchema ?? null,
    annotations: t.annotations ?? {},
  });
async function discover(cl) {
  const out = [];
  let cursor;
  const cursors = new Set();
  do {
    const page = await cl.listTools(cursor ? { cursor } : {}, {
      timeout: 8000,
    });
    out.push(...page.tools);
    if (out.length > 512 || cursors.has(page.nextCursor)) invalid();
    cursor = page.nextCursor;
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return out;
}
export async function inspect(p) {
  const cl = await open(p);
  try {
    return (await discover(cl)).map((t) => ({
      name: t.name,
      schemaHash: signature(t),
      inputSchema: t.inputSchema,
      description: t.description,
      annotations: t.annotations,
    }));
  } finally {
    await cl.close();
  }
}
async function invoke(p, t, args) {
  const reviewed = z.object(shape(t)).strict().parse(args);
  const inputs = { ...t.fixed, ...reviewed };
  const cl = await open(p);
  try {
    const ts = await discover(cl);
    const matches = ts.filter((x) => x.name === t.name);
    if (
      matches.length !== 1 ||
      signature(matches[0]) !== t.schemaHash ||
      (t.mode === "read" &&
        (matches[0].annotations?.readOnlyHint === false ||
          matches[0].annotations?.destructiveHint === true))
    )
      throw Error("Provider catalog changed. Review locally.");
    const result = await cl.callTool(
      { name: t.name, arguments: inputs },
      undefined,
      { timeout: 12000 },
    );
    if (result.isError)
      throw Error(
        "Upstream rejected operation; verify at source before retry.",
      );
    let chunks =
      result.content?.filter((c) => c.type === "text").map((c) => c.text) ?? [];
    if (!chunks.length && result.structuredContent)
      chunks = [JSON.stringify(result.structuredContent)];
    const out = chunks.join("\n");
    if (
      /(?:-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+[a-z0-9._~+\/-]{16,}|(?:access_token|refresh_token|client_secret|api_key)["\x27]?\s*[:=]\s*["\x27]?[a-z0-9._~+\/-]{12,}|\bgh[pousr]_[a-z0-9]{25,})/i.test(
        out,
      )
    )
      throw Error("Credential-shaped response withheld.");
    if (Buffer.byteLength(out) > 32768)
      throw Error(
        "Provider result exceeds delivery limit; use a smaller read or check write at source.",
      );
    return {
      content: [
        { type: "text", text: out || "Provider completed; no text result." },
      ],
    };
  } finally {
    await cl.close();
  }
}
const expires = 5 * 60 * 1000;
const opt = (r, p, t) => digest({ connection: p.connection, tool: t });
async function queue(root, entry) {
  const d = path.join(root, "pending");
  await fs.mkdir(d, { recursive: true, mode: 0o700 });
  if ((await fs.realpath(d)) !== d) invalid();
  const items = await fs.readdir(d);
  for (const k of items) {
    if (
      /^[0-9a-f-]{36}\.json$/.test(k) &&
      Date.now() -
        (await fs.stat(path.join(d, k)).catch(() => ({ mtimeMs: Date.now() })))
          .mtimeMs >
        expires
    )
      await fs.unlink(path.join(d, k)).catch(() => {});
  }
  if ((await fs.readdir(d)).length >= 32)
    throw Error("Pending approval queue full.");
  const id = randomUUID();
  const data = { ...entry, id, expires: Date.now() + expires };
  await fs.writeFile(path.join(d, id + ".json"), JSON.stringify(data), {
    flag: "wx",
    mode: 0o600,
  });
  return {
    content: [
      {
        type: "text",
        text: "PENDING LOCAL OWNER APPROVAL; not executed. ID: " + id,
      },
    ],
  };
}
const baseName =
  /^[\p{L}\p{N} _-][\p{L}\p{N} ._-]{0,118}\.(?:txt|md|csv|json)$/u;
const fileArgs = z
  .object({
    name: z.string().regex(baseName),
    text: z.string().max(16000),
    expected: z.union([z.literal("NEW"), z.string().regex(/^[a-f0-9]{64}$/)]),
  })
  .strict();
async function save(root, args) {
  const name = fileArgs.parse(args).name;
  const lock = path.join(
    root,
    ".save-" + hash(name.toLowerCase().normalize("NFC")),
  );
  const l = await fs.open(lock, "wx", 0o600);
  await l.close();
  try {
    return await saveLocked(root, args);
  } finally {
    await fs.unlink(lock);
  }
}
async function saveLocked(root, args) {
  const a = fileArgs.parse(args);
  const dir = path.join(root, "Shared");
  if ((await fs.realpath(dir)) !== dir) invalid();
  const p = path.join(dir, a.name);
  if (a.expected === "NEW")
    await fs.writeFile(p, a.text, { mode: 0o600, flag: "wx" });
  else {
    const h = await fs.open(p, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const st = await h.stat();
      if (
        !st.isFile() ||
        st.nlink !== 1 ||
        st.size > 32768 ||
        hash(await h.readFile()) !== a.expected
      )
        invalid();
    } finally {
      await h.close();
    }
    const tmp = path.join(dir, ".localink-tmp-" + randomUUID());
    try {
      await fs.writeFile(tmp, a.text, { flag: "wx", mode: 0o600 });
      await fs.rename(tmp, p);
    } finally {
      await fs.unlink(tmp).catch(() => {});
    }
  }
  return { saved: a.name, sha256: hash(a.text) };
}
export async function decision(root, id, confirm) {
  if (!/^[a-f0-9-]{36}$/.test(id)) invalid();
  const d = path.join(root, "pending");
  if ((await fs.realpath(d)) !== d) invalid();
  const p = path.join(d, id + ".json");
  const e = await protectedFile(p);
  if (e.id !== id || e.expires < Date.now()) invalid();
  const r = await registry(root);
  const prov = r.providers.find((p) => p.id === e.provider),
    t = prov?.tools.find((t) => t.alias === e.alias);
  let action;
  if (e.kind === "file" && r.workspaceWrites) {
    action = { destination: "Shared/" + e.args.name, ...e.args };
  } else if (
    e.kind === "provider" &&
    t?.mode === "write" &&
    opt(r, prov, t) === e.policy
  ) {
    action = {
      provider: prov.id,
      tool: t.name,
      inputs: { ...t.fixed, ...e.args },
    };
  } else invalid();
  const fingerprint = digest({ entry: e, action });
  if (!confirm)
    return { action, expires: new Date(e.expires).toISOString(), fingerprint };
  if (confirm !== fingerprint) invalid();
  const claim = p + ".running";
  await fs.rename(p, claim);
  try {
    return e.kind === "file"
      ? await save(root, e.args)
      : await invoke(prov, t, e.args);
  } finally {
    await fs.unlink(claim);
  }
}
export function extensions(s, root, r, write) {
  const wrap = (fn) => async (a) => {
    try {
      return await fn(a);
    } catch {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "Request was not delivered, or upstream result is uncertain. Check the owner's config/schema, limits and source before retrying; never retry a write automatically.",
          },
        ],
      };
    }
  };
  const register = (n, d, shape, mode, fn) =>
    s.registerTool(
      n,
      {
        description: d,
        inputSchema: shape,
        annotations: {
          readOnlyHint: mode === "read",
          destructiveHint: mode === "write",
          idempotentHint: mode === "read",
          openWorldHint: true,
        },
      },
      wrap(fn),
    );
  if (write && r.workspaceWrites)
    register(
      "localink_save",
      "Request local-owner approval to create or replace one UTF‑8 file at the root of Shared. expected=NEW or SHA256 of current contents. No delete.",
      fileArgs.shape,
      "write",
      (a) => queue(root, { kind: "file", args: a }),
    );
  for (const p of r.providers)
    for (const t of p.tools) {
      if (t.mode === "write" && !write) continue;
      register(
        "localink_ext_" + t.alias,
        t.description,
        shape(t),
        t.mode,
        (a) =>
          t.mode === "read"
            ? invoke(p, t, a)
            : queue(root, {
                kind: "provider",
                provider: p.id,
                alias: t.alias,
                policy: opt(r, p, t),
                args: a,
              }),
      );
    }
}

export async function tryRead(r, alias, args) {
  for (const p of r.providers) {
    const t = p.tools.find((t) => t.alias === alias && t.mode === "read");
    if (t) return invoke(p, t, args);
  }
  invalid();
}
