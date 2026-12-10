import { expect, type Page, test } from "@playwright/test";
import { E2E_COOK, signInWithEmailLink } from "./fixtures";

/** Set E2E_SHOTS=<dir> to save screenshots for review. */
async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) {
    await page.screenshot({
      path: `${process.env.E2E_SHOTS}/phone-${name}.png`,
      fullPage: true,
    });
  }
}

// One household, changed step by step.
test.describe.configure({ mode: "serial" });

test("adds groceries from a note and keeps the inventory up to date", async ({
  page,
}) => {
  await signInWithEmailLink(page, E2E_COOK.email);
  await page
    .getByRole("navigation", { name: "Hlavní navigace" })
    .getByRole("link", { name: "Zásoby" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Zásoby" }),
  ).toBeVisible();
  await expect(page.getByText("Zásoby jsou zatím prázdné")).toBeVisible();

  // "Přidat" opens the camera; typing is the second way in.
  await page.getByRole("link", { name: "Přidat" }).click();
  await page.getByRole("link", { name: "Napsat ručně" }).click();

  // The note is parsed by the (replayed) text model.
  await page
    .getByLabel("Co přibylo?")
    .fill("mléko, 6 vajec, kuřecí prsa, sýr na pizzu");
  await page.getByRole("button", { name: "Pokračovat" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Kontrola položek" }),
  ).toBeVisible();
  await expect(page.getByText("Z textu · 4 položky")).toBeVisible();
  await expect(page.getByText("Zkontrolujte, co AI rozpoznala")).toBeVisible();
  await expect(page.getByText("AI si není jistá – potvrďte")).toBeVisible();
  await expect(page.getByText("za 2 dny")).toBeVisible();
  const save = page.getByRole("button", { name: /^Uložit \d+ polož/ });
  await expect(save).toHaveText("Uložit 3 položky");

  // Confirm the unsure item, and fix a quantity by hand.
  await page.getByRole("button", { name: "Ověřit" }).click();
  await expect(save).toHaveText("Uložit 4 položky");
  await page.getByRole("button", { name: /^Kuřecí prsa/ }).click();
  await page.getByLabel("Množství").fill("cca 500 g");
  await page.getByRole("button", { name: "Hotovo" }).click();
  await save.click();

  // Back on the list: chicken expires soonest.
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole("button", { name: "Vše · 4" })).toBeVisible();
  const soon = page.getByRole("region", { name: "Spotřebujte brzy" });
  await expect(soon.getByRole("button", { name: /Kuřecí prsa/ })).toContainText(
    "cca 500 g · Lednice",
  );
  await expect(soon).toContainText("2 dny");
  const fridge = page.getByRole("region", { name: "Lednice" });
  await expect(fridge.getByRole("button", { name: /Vejce/ })).toContainText(
    "6 ks",
  );

  // Quick actions: used up, and one egg less.
  await soon.getByRole("button", { name: /Kuřecí prsa/ }).click();
  const sheet = page.getByRole("dialog", { name: "Kuřecí prsa" });
  await sheet.getByRole("button", { name: "Spotřebováno" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Vše · 3" })).toBeVisible();

  await fridge.getByRole("button", { name: /Vejce/ }).click();
  const eggs = page.getByRole("dialog", { name: "Vejce" });
  await eggs.getByRole("button", { name: "Méně" }).click();
  await expect(eggs.getByRole("textbox", { name: "Množství" })).toHaveValue(
    "5 ks",
  );
  await eggs.getByRole("button", { name: "Mrazák" }).click();
  await page.keyboard.press("Escape");
  await expect(
    page
      .getByRole("region", { name: "Mrazák" })
      .getByRole("button", { name: /Vejce/ }),
  ).toContainText("5 ks");

  // Filters and search.
  await page.getByRole("button", { name: "Mrazák · 1" }).click();
  await expect(page.getByRole("button", { name: /Mléko/ })).toBeHidden();
  await page.getByRole("button", { name: "Vše · 3" }).click();
  await page.getByRole("button", { name: "Hledat v zásobách" }).click();
  await page.getByRole("searchbox").fill("mleko");
  await expect(
    page.getByRole("button", { name: /Mléko polotučné/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Vejce/ })).toBeHidden();

  await page.reload();
  await expect(page.getByRole("button", { name: "Vše · 3" })).toBeVisible();
});

test("adds groceries from a receipt photo, round by round", async ({
  page,
}) => {
  await signInWithEmailLink(page, E2E_COOK.email);
  await page.goto("/inventory");
  await expect(page.getByRole("button", { name: "Vše · 3" })).toBeVisible();
  await page.getByRole("link", { name: "Přidat" }).click();

  // No camera in the test browser: the gallery still works.
  await expect(page.getByRole("status")).toContainText(
    "Fotoaparát se nepodařilo spustit",
  );
  await page.getByRole("radio", { name: "Účtenka" }).click();
  const receipt = "tests/fixtures/photos/receipt.jpg";
  await page.getByTestId("photo-input").setInputFiles(receipt);

  // Step 2: what the AI found on the round's photos.
  await expect(
    page.getByRole("heading", { level: 1, name: "Co je na fotce" }),
  ).toBeVisible();
  await expect(
    page.getByText("Kolo 1 · 1 fotka · AI našla 3 položky"),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Fotka 1" })).toBeVisible();
  await shot(page, "scan-round");
  await page.getByRole("button", { name: "Ke schválení" }).click();

  // Step 3: approve. Nothing of it is at home yet.
  await expect(
    page.getByRole("heading", { level: 1, name: "Schválit a přidat" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Už máte doma" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Přidat 3 položky" }).click();

  // Back on the camera for the next round, with a running count.
  await expect(page.getByRole("status").first()).toContainText(
    "Přidány 3 položky · celkem 3",
  );
  const done = page.getByRole("button", { name: /^Hotovo/ });
  await expect(done).toContainText("3");
  await shot(page, "scan-next-round");

  // The same receipt again: everything is already at home.
  await page.getByTestId("photo-input").setInputFiles(receipt);
  await expect(
    page.getByText("Kolo 2 · 1 fotka · AI našla 3 položky"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ke schválení" }).click();
  const have = page.getByRole("region", { name: "Už máte doma" });
  await expect(have.getByRole("listitem")).toHaveCount(3);
  const butter = have.getByRole("radiogroup", { name: "Co s položkou Máslo" });
  await expect(
    butter.getByRole("radio", { name: "Přičíst → 500 g" }),
  ).toBeChecked();
  await have
    .getByRole("radiogroup", { name: "Co s položkou Bílý jogurt" })
    .getByRole("radio", { name: "Vynechat" })
    .click();
  await shot(page, "scan-approve");
  await page.getByRole("button", { name: "Přidat 2 položky" }).click();
  await expect(page.getByRole("status").first()).toContainText(
    "Přidány 2 položky · celkem 5",
  );

  // Take the round back.
  await page.getByRole("button", { name: "Vrátit" }).click();
  await expect(done).toContainText("3");
  await done.click();

  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole("button", { name: "Vše · 6" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Máslo/ })).toContainText(
    "250 g",
  );
});
