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

test("shows recipes in a grid and the detail in columns", async ({ page }) => {
  await signInWithEmailLink(page, viewer());
  await page.goto("/recipes/cookbook");
  const card = page.getByRole("link", { name: /Krémové kuřecí rizoto/ });
  await expect(card).toBeVisible();
  await shot(page, "cookbook");
  await card.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Krémové kuřecí rizoto" }),
  ).toBeVisible();
  // Ingredients and steps sit side by side, not stacked.
  const ingredients = await page
    .getByRole("heading", { name: "Suroviny" })
    .boundingBox();
  const steps = await page
    .getByRole("heading", { name: /^Postup/ })
    .boundingBox();
  if (test.info().project.name === "desktop") {
    expect(steps!.x).toBeGreaterThan(ingredients!.x + 200);
  } else {
    expect(steps!.y).toBeGreaterThan(ingredients!.y);
  }
  // The start button is in the top bar, not a sticky footer.
  await expect(page.getByRole("button", { name: "Začít vařit" })).toHaveCount(
    1,
  );
  await shot(page, "recipe");
});

test("shows the shopping list next to the receipt scan", async ({ page }) => {
  await signInWithEmailLink(page, viewer());
  await page.goto("/shopping");
  const add = await page
    .getByRole("textbox", { name: "Přidat položku" })
    .boundingBox();
  const scan = await page
    .getByRole("link", { name: "Vyfotit nákup" })
    .boundingBox();
  expect(scan!.x).toBeGreaterThan(add!.x + add!.width);
  await shot(page, "shopping");
});

test("cooks with the AI chat as a side panel", async ({ page }) => {
  await signInWithEmailLink(page, viewer());
  await page.goto("/recipes/cookbook");
  await page.getByRole("link", { name: /Krémové kuřecí rizoto/ }).click();
  await page.getByRole("button", { name: "Začít vařit" }).click();
  await expect(page).toHaveURL(/\/cook\//);
  await expect(
    page.getByRole("heading", { name: "Připravte si na stůl" }),
  ).toBeVisible();
  await shot(page, "cook-table");

  await page.getByRole("button", { name: "Mám vše na stole" }).click();
  await page.getByRole("button", { name: "Hotovo, začít vařit" }).click();
  await page.getByRole("button", { name: "Zeptat se AI" }).click();
  const chat = page.getByRole("complementary", { name: "Zeptat se AI" });
  await expect(chat).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await shot(page, "cook-chat");
  await chat.getByRole("button", { name: "Zavřít chat" }).click();
  await expect(chat).toHaveCount(0);
});

test("takes photos with the camera on tablets, uploads on desktops", async ({
  page,
}) => {
  await signInWithEmailLink(page, viewer());
  await page.goto("/inventory/photo");
  if (test.info().project.name === "desktop") {
    await expect(
      page.getByRole("heading", { name: "Přetáhněte fotky sem" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Vyfotit" })).toHaveCount(0);
  } else {
    await expect(page.getByRole("button", { name: "Vyfotit" })).toBeVisible();
  }
  await shot(page, "photo");
});

test("shows settings with a section menu", async ({ page }) => {
  await signInWithEmailLink(page, viewer());
  await page.goto("/settings");
  const menu = page.getByRole("navigation", { name: "Sekce nastavení" });
  await expect(
    menu.getByRole("link", { name: "Profil", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await shot(page, "settings");
  for (const [name, url, file] of [
    ["AI a modely", /\/settings\/ai$/, "settings-ai"],
    ["Chuťový profil", /\/settings\/taste$/, "settings-taste"],
    ["Kuchyňské vybavení", /\/settings\/equipment$/, "settings-equipment"],
    ["Domácnost a pozvánky", /\/settings\/household$/, "settings-household"],
  ] as const) {
    await menu.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(menu.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await shot(page, file);
  }
});
