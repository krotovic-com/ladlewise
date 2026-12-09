import { expect, test } from "@playwright/test";

test("home page shows the app name and the Czech tagline from the database", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ladlewise" })).toBeVisible();
  await expect(page.getByTestId("tagline")).toContainText(
    "Vaříte z toho, co máte doma",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "cs");
});

test("health check reports the database as reachable", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: "ok" });
});
