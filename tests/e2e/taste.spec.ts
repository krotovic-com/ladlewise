import { expect, test } from "@playwright/test";
import { E2E_TASTER, signInWithEmailLink } from "./fixtures";

// Both steps change the same household's settings.
test.describe.configure({ mode: "serial" });

async function openSettings(page: import("@playwright/test").Page) {
  await page
    .getByRole("navigation", { name: "Hlavní navigace" })
    .getByRole("link", { name: "Nastavení" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nastavení" }),
  ).toBeVisible();
}

test("sets up the taste profile", async ({ page }) => {
  await signInWithEmailLink(page, E2E_TASTER.email);
  await openSettings(page);
  const row = page.getByRole("link", { name: /Chuťový profil/ });
  await expect(row).toContainText("2 porce");
  await row.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Chuťový profil" }),
  ).toBeVisible();

  // Hard rules: a preset and the person's own allergy.
  await page.getByRole("button", { name: "+ Přidat" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Diety a alergie" });
  await sheet.getByRole("button", { name: "Bez arašídů" }).click();
  await expect(
    sheet.getByRole("button", { name: "Bez arašídů" }),
  ).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Jiná alergie nebo dieta").fill("celer");
  await sheet.getByRole("button", { name: "Přidat", exact: true }).click();
  await sheet.getByRole("button", { name: "Hotovo" }).click();
  await expect(
    page.getByRole("button", { name: "Odebrat: Bez arašídů" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Odebrat: celer" }),
  ).toBeVisible();

  // Dislikes, cuisines, servings and skill.
  await page.getByRole("button", { name: "+ Přidat" }).last().click();
  await page.getByLabel("Co nemáte rádi").fill("Koriandr");
  await page.getByRole("button", { name: "Přidat", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Odebrat: Koriandr" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Italská" }).click();
  await page.getByRole("button", { name: "Česká" }).click();
  await page.getByRole("button", { name: "Více porcí" }).click();
  await page.getByRole("radio", { name: "Zkušený" }).click();

  await page.getByRole("button", { name: "Uložit profil" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nastavení" }),
  ).toBeVisible();
  await expect(row).toContainText(
    "Bez arašídů, celer · 3 porce · italská, česká",
  );

  // Everything is still there when the profile is opened again.
  await row.click();
  await expect(
    page.getByRole("button", { name: "Odebrat: Koriandr" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Italská" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("radio", { name: "Zkušený" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("adds kitchen equipment from a photo and edits it", async ({ page }) => {
  await signInWithEmailLink(page, E2E_TASTER.email);
  await openSettings(page);
  const row = page.getByRole("link", { name: /Kuchyňské vybavení/ });
  await expect(row).toContainText("Vyfoťte troubu, desku a další spotřebiče");
  await row.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Kuchyňské vybavení" }),
  ).toBeVisible();

  await page
    .getByTestId("equipment-photo-input")
    .setInputFiles("tests/fixtures/photos/oven.jpg");
  const card = page.getByRole("listitem").filter({ hasText: "Trouba" });
  await expect(card).toContainText("Bosch HBA534BS0");
  await expect(card).toContainText("Rozpoznáno AI");
  await expect(card).toContainText("Horkovzduch 3D");
  await expect(card).toContainText("max 275 °C");

  await card.getByRole("button", { name: "Upravit: Trouba" }).click();
  const sheet = page.getByRole("dialog", { name: "Upravit spotřebič" });
  await sheet.getByLabel("Model").fill("HBA534BS1");
  await sheet.getByRole("button", { name: "Uložit" }).click();
  await expect(sheet).toBeHidden();
  await expect(card).toContainText("Bosch HBA534BS1");
  await expect(card).not.toContainText("Rozpoznáno AI");

  await page.getByRole("link", { name: "Zpět" }).click();
  await expect(row).toContainText("1 spotřebič");
});
