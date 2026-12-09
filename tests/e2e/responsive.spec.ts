import { expect, test, type Page } from "@playwright/test";
import { E2E_VIEWERS, signInWithEmailLink } from "./fixtures";

// The tests share one account per project, so run them one after another.
test.describe.configure({ mode: "default" });

function viewer() {
  return E2E_VIEWERS[test.info().project.name as keyof typeof E2E_VIEWERS]
    .email;
}

// Runs in the "tablet" and "desktop" projects only (see playwright.config.ts).

/** Set E2E_SHOTS=<dir> to save a screenshot of each screen for review. */
async function shot(page: Page, name: string) {
  const dir = process.env.E2E_SHOTS;
  if (!dir) return;
  const project = test.info().project.name;
  await page.screenshot({ path: `${dir}/${project}-${name}.png` });
}

test("uses side navigation instead of the bottom tab bar", async ({ page }) => {
  await signInWithEmailLink(page, viewer());
  const nav = page.getByRole("navigation", { name: "Hlavní navigace" });
  await expect(nav).toHaveCount(1);
  await expect(
    nav.getByRole("link", { name: "Domů", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Spotřebujte brzy" }),
  ).toBeVisible();
  await shot(page, "home");

  await nav.getByRole("link", { name: "Zásoby", exact: true }).click();
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(
    nav.getByRole("link", { name: "Zásoby", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  // The search field is always shown; no floating add button.
  await expect(
    page.getByRole("searchbox", { name: "Hledat v zásobách" }),
  ).toBeVisible();
  await shot(page, "inventory");
});

test("opens an inventory item in a side panel", async ({ page }) => {
  await signInWithEmailLink(page, viewer());
  await page.goto("/inventory");
  const first = page
    .getByRole("main")
    .getByRole("listitem")
    .getByRole("button")
    .first();
  const name = (await first
    .locator("span.font-semibold")
    .first()
    .textContent())!;
  await first.click();
  const panel = page.getByRole("complementary", { name });
  await expect(panel).toBeVisible();
  // A panel, not a modal: the list stays usable.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await shot(page, "item-panel");
  await panel.getByRole("button", { name: "Zavřít" }).click();
  await expect(panel).toHaveCount(0);
});
