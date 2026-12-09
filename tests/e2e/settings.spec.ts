import { expect, test } from "@playwright/test";
import { E2E_OWNER, signInWithEmailLink } from "./fixtures";

// These steps share the e2e household's AI settings, so run them in order.
test.describe.configure({ mode: "serial" });

const VALID_KEY = "sk-ant-e2e-test-key-0000-9z8y";

test("sets up Claude: key, models and monthly limit", async ({ page }) => {
  await signInWithEmailLink(page, E2E_OWNER.email);

  await page
    .getByRole("navigation", { name: "Hlavní navigace" })
    .getByRole("link", { name: "Nastavení" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nastavení" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("E2E domácnost · 1 člen"),
  ).toBeVisible();
  const aiRow = page.getByRole("link", { name: /AI a modely/ });
  await expect(aiRow).toContainText("Claude · zatím bez API klíče");

  await aiRow.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "AI a modely" }),
  ).toBeVisible();
  await expect(page.getByTestId("api-key-mask")).toHaveText(
    "Klíč zatím není nastavený",
  );

  // A key that Anthropic rejects is not saved.
  await page.getByRole("button", { name: "Přidat klíč" }).click();
  await page.getByLabel("Nový API klíč").fill("sk-ant-invalid-key-000000");
  await page.getByRole("button", { name: "Ověřit a uložit" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "nepřijal" }),
  ).toBeVisible();

  // A valid key is stored and only its last 4 characters come back.
  await page.getByLabel("Nový API klíč").fill(VALID_KEY);
  await page.getByRole("button", { name: "Ověřit a uložit" }).click();
  await expect(page.getByTestId("api-key-mask")).toHaveText(
    "sk-ant-••••••••••••9z8y",
  );
  await expect(page.getByText("Ověřeno")).toBeVisible();
  await page.reload();
  expect(await page.content()).not.toContain(VALID_KEY);

  // Defaults, then a change that survives a reload.
  await expect(page.getByLabel("Rozpoznávání fotek a účtenek")).toHaveValue(
    "claude-sonnet-5-5",
  );
  await expect(page.getByLabel("Párování položek a text")).toHaveValue(
    "claude-haiku-5-5",
  );
  await page
    .getByLabel("Návrhy a úpravy receptů")
    .selectOption("claude-opus-5-5");
  await expect(
    page.locator("span").filter({ hasText: /^Claude Opus 5.5$/ }),
  ).toBeVisible();

  // Spend and limit.
  await expect(page.getByTestId("month-spend")).toHaveText(/^3,20\s€ z 10\s€$/);
  await page.getByRole("button", { name: "Zvýšit limit" }).click();
  await expect(page.getByTestId("monthly-cap")).toHaveText(/^15\s€$/);
  await expect(page.getByTestId("month-spend")).toHaveText(/^3,20\s€ z 15\s€$/);

  await page.reload();
  await expect(page.getByLabel("Návrhy a úpravy receptů")).toHaveValue(
    "claude-opus-5-5",
  );
  await expect(page.getByTestId("monthly-cap")).toHaveText(/^15\s€$/);

  // Usage per use case.
  await page.getByRole("link", { name: "Využití" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Využití AI" }),
  ).toBeVisible();
  await expect(page.getByText("Návrhy receptů")).toBeVisible();
  await expect(page.getByText("1× dotaz")).toBeVisible();

  // The hub now shows the month's spend.
  await page.getByRole("link", { name: "Zpět" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "AI a modely" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Zpět" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nastavení" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /AI a modely/ })).toContainText(
    /Claude · tento měsíc 3,20\s€ z 15\s€/,
  );
});
