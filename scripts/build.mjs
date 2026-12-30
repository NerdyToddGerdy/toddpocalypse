import { build, context } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");
const watch = process.argv.includes("--watch");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(resolve(root, "public"), dist, { recursive: true });
// §3 palette (#52) lives with the source, not in public/. Re-run the build after editing it.
await cp(resolve(root, "src/ui/theme/tokens.css"), resolve(dist, "tokens.css"));

// Stamp the version on the page's own files, so a cached copy from an older release
// is never mixed with a newer page, and publish it for the in-game update check.
const version = (await readFile(resolve(root, "src/changelog.ts"), "utf8")).match(/VERSION = "([^"]+)"/)[1];
const page = resolve(dist, "index.html");
const html = await readFile(page, "utf8");
await writeFile(page, html.replace(/(href|src)="(tokens\.css|style\.css|game\.js)"/g, `$1="$2?v=${version}"`));
await writeFile(resolve(dist, "version.json"), JSON.stringify({ version }));

const options = {
  entryPoints: [resolve(root, "src/main.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  outfile: resolve(dist, "game.js"),
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
  console.log("watching for changes…");
} else {
  await build(options);
}
