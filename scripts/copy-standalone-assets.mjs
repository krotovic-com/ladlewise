// The standalone server does not include static assets; copy them next to it
// so `pnpm start` (and the Docker image) serve them.
import { cpSync, existsSync } from "node:fs";

cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
if (existsSync("public")) {
  cpSync("public", ".next/standalone/public", { recursive: true });
}
