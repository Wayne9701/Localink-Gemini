import { inventory, manage } from "./manage.mjs";
import readline from "node:readline/promises";
// Local-only administration. Never register these operations as MCP tools.
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { registry, inspect, decision, tryRead } from "./bridge.mjs";
const root = await fs.realpath(
  path.join(os.homedir(), ".localink-gemini-personal"),
);
const [cmd, id, fingerprint] = process.argv.slice(2);
try {
  const r = await registry(root);
  let result;
  if (cmd === "try-read")
    result = await tryRead(r, id, JSON.parse(fingerprint ?? "{}"));
  else if (cmd === "inventory") result = await inventory(id);
  else if (
    [
      "add-http",
      "add-node",
      "add-python",
      "add-native",
      "grant",
      "revoke",
      "remove",
      "workspace-writes",
    ].includes(cmd)
  )
    result = await manage(root, process.argv.slice(2));
  else if (cmd === "validate")
    result = {
      workspaceWrites: r.workspaceWrites,
      providers: r.providers.map((x) => ({
        id: x.id,
        approved: x.tools.map((t) => [t.alias, t.mode]),
      })),
    };
  else if (cmd === "inspect") {
    const p = r.providers.find((x) => x.id === id);
    if (!p) throw Error("Unknown provider");
    result = await inspect(p);
  } else if (cmd === "preview") result = await decision(root, id);
  else if (cmd === "approve" && fingerprint) {
    const preview = await decision(root, id);
    if (
      !process.stdin.isTTY ||
      !process.stdout.isTTY ||
      preview.fingerprint !== fingerprint
    )
      throw Error(
        "Interactive local owner and current preview fingerprint required",
      );
    console.log(JSON.stringify(preview, null, 2));
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      if (
        (await rl.question(
          "Owner: type APPROVE to execute exactly this operation: ",
        )) !== "APPROVE"
      )
        throw Error("Not approved");
    } finally {
      rl.close();
    }
    result = await decision(root, id, fingerprint);
  } else
    throw Error(
      "Usage: node owner.mjs validate | inspect PROVIDER | preview REQUEST | approve REQUEST FINGERPRINT",
    );
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
