import { expect, test } from "@playwright/test";
import { E2E_CHEF, signInWithEmailLink } from "./fixtures";

test("keeps the inventory and shopping list readable offline", async ({
  page,
  context,
}) => {
  await signInWithEmailLink(page, E2E_CHEF.email);
  await page.goto("/inventory");
  await expect(page.getByText("Baby špenát")).toBeVisible();

  // The service worker saves this page and the main tabs in the background.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const cache = await caches.open("lw-pages-v1");
          const saved = await Promise.all(
            ["/", "/inventory", "/shopping", "/offline"].map((p) =>
              cache.match(p),
            ),
          );
          return saved.every(Boolean);
        }),
      { timeout: 20_000 },
    )
    .toBe(true);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByText("Baby špenát")).toBeVisible();
    await expect(page.getByRole("status").first()).toContainText(
      "Jste offline",
    );

    // Moving between tabs falls back to the saved copy.
    await page
      .getByRole("navigation", { name: "Hlavní navigace" })
      .getByRole("link", { name: "Nákup", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Nákupní seznam" }),
    ).toBeVisible();

    // A page that was never saved shows the offline page.
    await page.goto("/settings/ai");
    await expect(
      page.getByRole("heading", { level: 1, name: "Jste offline" }),
    ).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
