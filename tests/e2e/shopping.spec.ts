import { expect, test } from "@playwright/test";
import { E2E_SHOPPER, signInWithEmailLink } from "./fixtures";

// The scan is recorded against the seeded list, so it runs first.
test.describe.configure({ mode: "serial" });

test("clears the list from a receipt photo", async ({ page }) => {
  await signInWithEmailLink(page, E2E_SHOPPER.email);
  await page.getByRole("link", { name: "Nákup", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nákupní seznam" }),
  ).toBeVisible();
  await expect(
    page.getByText("Sdílený v domácnosti · 4 položky"),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Dochází" }).getByText("Olivový olej"),
  ).toBeVisible();
  await expect(page.getByText("v zásobách už jen trocha")).toBeVisible();

  await page.getByRole("link", { name: "Vyfotit nákup" }).click();
  const status = page.getByRole("status");
  await expect(status).toContainText("Fotoaparát se nepodařilo spustit");
  await page
    .getByTestId("photo-input")
    .setInputFiles("tests/fixtures/photos/receipt.jpg");
  await expect(status).toContainText("1 fotka");
  await page.getByRole("button", { name: /^Hotovo/ }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Kontrola nákupu" }),
  ).toBeVisible();
  await expect(page.getByText(/^Účtenka Albert · /)).toBeVisible();
  await expect(
    page.getByText("Spárováno se seznamem: 2. Nové do zásob: 1."),
  ).toBeVisible();

  const matched = page.getByRole("region", { name: "Odškrtne se ze seznamu" });
  await expect(matched.getByRole("checkbox")).toHaveCount(2);
  await expect(matched.getByText("Na účtence: RAJC.CHERRY 250G")).toBeVisible();
  // The tomatoes were sold out after all.
  await matched
    .getByRole("checkbox", { name: "Koupeno: Cherry rajčata" })
    .click();

  const added = page.getByRole("region", {
    name: "Nové do zásob (nebylo na seznamu)",
  });
  await added.getByRole("button", { name: "Kam uložit: Lednice" }).click();
  await expect(
    added.getByRole("button", { name: "Kam uložit: Mrazák" }),
  ).toBeVisible();
  // The yogurt goes to the pantry for a picnic tomorrow.
  await added.getByRole("button", { name: "Kam uložit: Mrazák" }).click();
  await expect(
    added.getByRole("button", { name: "Kam uložit: Spíž" }),
  ).toBeVisible();

  const remaining = page.getByRole("region", { name: "Zůstává na seznamu" });
  await expect(remaining.getByText("Na účtence nenalezeno")).toHaveCount(2);
  await remaining.getByRole("checkbox", { name: "Koupeno: Koriandr" }).click();

  await page.getByRole("button", { name: "Potvrdit a doplnit zásoby" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await expect(
    page.getByText("Sdílený v domácnosti · 2 položky"),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Koupeno: Máslo" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Koupeno: Koriandr" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Koupeno: Cherry rajčata" }),
  ).not.toBeChecked();

  await page.getByRole("link", { name: "Zásoby" }).click();
  await expect(page.getByRole("button", { name: "Vše · 2" })).toBeVisible();
  await page.getByRole("button", { name: "Spíž · 1" }).click();
  await expect(page.getByRole("button", { name: /Bílý jogurt/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Máslo/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Vše/ }).click();
  await expect(page.getByRole("button", { name: /Máslo/ })).toContainText(
    "250 g",
  );
});

test("adds, ticks and removes items by hand", async ({ page }) => {
  await signInWithEmailLink(page, E2E_SHOPPER.email);
  await page.goto("/shopping");

  const input = page.getByRole("textbox", { name: "Přidat položku" });
  await input.fill("Banány");
  await input.press("Enter");
  const manual = page.getByRole("region", { name: "Přidáno ručně" });
  await expect(manual.getByText("Banány")).toBeVisible();
  await expect(input).toHaveValue("");

  const banana = page.getByRole("checkbox", { name: "Koupeno: Banány" });
  await banana.click();
  await expect(banana).toBeChecked();
  await page.reload();
  await expect(banana).toBeChecked();
  await banana.click();
  await expect(banana).not.toBeChecked();

  // Edit the quantity, then take the oil off the list.
  await page.getByRole("button", { name: "Banány" }).click();
  const sheet = page.getByRole("dialog", { name: "Banány" });
  await sheet.getByLabel("Množství").fill("1 trs");
  await sheet.getByRole("button", { name: "Uložit" }).click();
  await expect(manual.getByText("1 trs")).toBeVisible();

  await page.getByRole("button", { name: /^Olivový olej/ }).click();
  await page
    .getByRole("dialog", { name: "Olivový olej" })
    .getByRole("button", { name: "Odebrat ze seznamu" })
    .click();
  await expect(page.getByRole("region", { name: "Dochází" })).toHaveCount(0);

  // Clear what was bought.
  await page.getByRole("button", { name: "Další možnosti" }).click();
  await page.getByRole("button", { name: "Odebrat odškrtnuté" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Koupeno: Máslo" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("checkbox", { name: "Koupeno: Banány" }),
  ).toBeVisible();
});
