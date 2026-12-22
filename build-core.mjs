// Compile five explicitly audited Apache-2.0 upstream files; no git clone, no production runtime.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
const here = path.dirname(fileURLToPath(import.meta.url));
const files = [
  "core/src/config/state-paths.ts",
  "core/src/workspace/workspace-registry.ts",
  "core/src/files/files-service.ts",
  "core/src/internal/errors.ts",
  "sdk/src/errors.ts",
];
for (const name of files) {
  const source = await fs.readFile(
    path.join(here, "vendor/upstream", name),
    "utf8",
  );
  const jsName = name.replace(/\.ts$/, ".js");
  const mapped = source.replaceAll(
    "'@localink/sdk'",
    "'" +
      path.posix.relative(path.posix.dirname(name), "sdk/src/errors.js") +
      "'",
  );
  const code = ts.transpileModule(mapped, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  const out = path.join(here, "vendor/build", jsName);
  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, code);
}
