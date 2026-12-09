// Bundles the worker and the migrate script into dist/ so the Docker image
// can run them with plain `node`, without TypeScript tooling.
import { build } from "esbuild";

await build({
  entryPoints: {
    worker: "src/worker/index.ts",
    migrate: "src/scripts/migrate.ts",
    "seed-owner": "src/scripts/seed-owner.ts",
  },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  tsconfig: "tsconfig.json",
  // pg optionally requires pg-native; it is not installed.
  external: ["pg-native"],
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: "info",
});
