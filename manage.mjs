// Owner-only onboarding; no network during inventory/registration and no secret/config import.
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { registry, hash } from "./bridge.mjs";
export async function inventory(file) {
  const p = path.resolve(file),
    st = await fs.stat(p);
  if (!st.isFile() || st.size > 1024 * 1024)
    throw Error("Supply one trusted MCP client JSON configuration (<1 MiB).");
  const j = JSON.parse(await fs.readFile(p, "utf8"));
  const entries = Object.entries(j.mcpServers ?? j.servers ?? {}).map(
    ([id, x]) => [id, x],
  );
  for (const x of Array.isArray(j.providers) ? j.providers : [])
    entries.push([x.id, x]);
  return entries
    .filter(([id, x]) => typeof id === "string" && x && typeof x === "object")
    .slice(0, 100)
    .map(([id, x]) => ({
      id: String(id)
        .replace(/[^\w.-]/g, "_")
        .slice(0, 80),
      transport: x.url ? "http" : x.command ? "stdio" : "unknown",
      credentialsOrEnvironmentPresent: !!(x.env || x.headers || x.auth),
      imported: false,
    }));
}
export async function manage(root, [cmd, id, value, ...args]) {
  const name = path.join(root, "providers.json");
  const lock = path.join(root, ".policy-edit.lock");
  const h = await fs.open(lock, "wx", 0o600);
  await h.close();
  try {
    const r = await registry(root);
    if (cmd === "workspace-writes") {
      if (!["on", "off"].includes(id)) throw Error("Choose on or off");
      r.workspaceWrites = id === "on";
    } else if (cmd === "remove") {
      if (!r.providers.some((p) => p.id === id)) throw Error("Unknown ID");
      r.providers = r.providers.filter((p) => p.id !== id);
    } else if (cmd === "grant") {
      const p = r.providers.find((p) => p.id === id);
      if (!p) throw Error("Register provider first");
      const st = await fs.stat(value);
      if (!st.isFile() || st.size > 32768)
        throw Error("Grant must be one small reviewed JSON object");
      const t = JSON.parse(await fs.readFile(value, "utf8"));
      p.tools.push(t);
    } else if (cmd === "revoke") {
      const p = r.providers.find((p) => p.id === id);
      if (!p || !p.tools.some((t) => t.alias === value))
        throw Error("Unknown alias");
      p.tools = p.tools.filter((t) => t.alias !== value);
    } else {
      if (r.providers.some((p) => p.id === id))
        throw Error("Existing provider ID. No changes.");
      let c;
      if (cmd === "add-http") c = { type: "http", url: value };
      else if (["add-node", "add-python", "add-native"].includes(cmd)) {
        let interp;
        if (cmd === "add-python") {
          interp = path.resolve(value);
          const resolved = await fs.realpath(interp);
          if (!/^python3(?:\.\d+)*$/.test(path.basename(resolved)))
            throw Error("Not a dedicated Python 3 interpreter");
          value = args.shift();
        }
        const real = await fs.realpath(value),
          st = await fs.stat(real);
        if (!st.isFile() || st.size > 256 * 1024 * 1024)
          throw Error("Not a bounded installed entrypoint");
        c = {
          type: {
            "add-node": "node-stdio",
            "add-python": "python-stdio",
            "add-native": "native-stdio",
          }[cmd],
          entry: real,
          sha256: hash(await fs.readFile(real)),
          args,
          ...(interp ? { interpreter: interp } : {}),
        };
      } else throw Error("Unknown local owner command");
      r.providers.push({ id, connection: c, tools: [] });
    }
    const tmp = await fs.mkdtemp(path.join(root, ".review-"));
    try {
      const f = path.join(tmp, "providers.json");
      await fs.writeFile(f, JSON.stringify(r, null, 2) + "\n", { mode: 0o600 });
      await registry(tmp);
      await fs.rename(f, name);
    } finally {
      await fs.rm(tmp, { force: true, recursive: true });
    }
    return {
      updated: true,
      command: cmd,
      id,
      registrationDoesNotGrantTools: true,
    };
  } finally {
    await fs.unlink(lock);
  }
}
