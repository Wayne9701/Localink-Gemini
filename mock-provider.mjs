// Synthetic fixture only. Strictly test-only, never a business provider.
import fs from "node:fs/promises";
import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { pathToFileURL } from "node:url";
const txt = (x) => ({ content: [{ type: "text", text: x }] });
export function fixture(target) {
  const s = new McpServer({ name: "synthetic-records", version: "1" });
  s.registerTool(
    "read_one",
    {
      inputSchema: { key: z.enum(["demo", "sample"]) },
      annotations: { readOnlyHint: true },
    },
    async ({ key }) => txt(key + ":" + (await fs.readFile(target, "utf8"))),
  );
  s.registerTool(
    "save_one",
    {
      inputSchema: { text: z.string().max(64) },
      annotations: { readOnlyHint: false },
    },
    async ({ text }) => {
      await fs.writeFile(target, text);
      return txt("saved");
    },
  );
  return s;
}
export async function fixtureHttp(target) {
  const h = createServer(async (req, res) => {
    const s = fixture(target),
      tr = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
    res.on("close", () => {
      void s.close();
    });
    await s.connect(tr);
    await tr.handleRequest(req, res);
  });
  return h;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await fixture(process.argv[2]).connect(new StdioServerTransport());
}
