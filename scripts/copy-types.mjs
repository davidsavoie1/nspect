import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const path = (file) => new URL(file, root);

await mkdir(path("dist/"), { recursive: true });

await Promise.all([
  copyFile(path("index.d.ts"), path("dist/nspect.d.ts")),
  copyFile(path("index.d.ts"), path("dist/nspect.d.cts")),
]);

const adapter = await readFile(path("specmaAdapter.d.ts"), "utf8");
await Promise.all([
  writeFile(
    path("dist/specmaAdapter.d.ts"),
    adapter.replaceAll("./index.js", "./nspect.js")
  ),
  writeFile(
    path("dist/specmaAdapter.d.cts"),
    adapter.replaceAll("./index.js", "./nspect.cjs")
  ),
]);
