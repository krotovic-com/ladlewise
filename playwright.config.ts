import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { E2E_AUTH_SECRET } from "./tests/e2e/fixtures";

// The standalone server does not read .env itself.
try {
  process.loadEnvFile();
} catch {
  // No .env file: rely on the environment (CI).
}

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    // Optional: use an already installed Chrome instead of Playwright's download.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
  },
  projects: [
    {
      name: "phone",
      use: { ...devices["Pixel 7"] },
      testIgnore: /responsive\.spec/,
    },
    // Tablet (landscape) and desktop layouts from the Figma pages.
    {
      name: "tablet",
      use: { viewport: { width: 1194, height: 834 }, hasTouch: true },
      testMatch: /responsive\.spec/,
    },
    {
      name: "desktop",
      use: { viewport: { width: 1440, height: 900 } },
      testMatch: /responsive\.spec/,
    },
  ],
  webServer: {
    // Runs the production build, the same server the Docker image runs.
    command: "pnpm build && pnpm start",
    env: {
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      APP_URL: baseURL,
      BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
      // Absolute: the standalone server changes its working directory.
      EMAIL_OUTBOX_DIR: path.resolve(".e2e-outbox"),
      RESEND_API_KEY: "",
      // Never call Claude from e2e tests.
      AI_MODE: "replay",
      AI_FIXTURES_DIR: path.resolve("tests/fixtures/ai"),
      UPLOADS_DIR: path.resolve(".data/e2e-uploads"),
      // Several tests sign in within seconds; the limit allows 3 per 10 s.
      AUTH_RATE_LIMIT: "off",
      // The import test reads a page served on 127.0.0.1.
      RECIPE_IMPORT_ALLOW_PRIVATE: "1",
    },
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
