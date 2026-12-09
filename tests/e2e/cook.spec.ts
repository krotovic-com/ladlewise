import { expect, test } from "@playwright/test";
import {
  E2E_COOK_QUESTION,
  E2E_COOK_RECIPE,
  E2E_HOMECOOK,
  signInWithEmailLink,
} from "./fixtures";

test("cooks a recipe step by step and deducts the inventory", async ({
  page,
}) => {
  await signInWithEmailLink(page, E2E_HOMECOOK.email);
  await page.goto("/recipes/cookbook");
  await page
    .getByRole("link", { name: new RegExp(E2E_COOK_RECIPE.title) })
    .click();
  await page.getByRole("button", { name: "Začít vařit" }).click();

  // 1. On the table.
  await expect(
    page.getByRole("heading", { level: 1, name: "Připravte si na stůl" }),
  ).toBeVisible();
  await expect(page.getByText("Než začnete")).toBeVisible();
  await expect(page.getByText("Suroviny · 5")).toBeVisible();
  const chicken = page.getByRole("checkbox", {
    name: "Mám na stole: Kuřecí prsa",
  });
  await chicken.click();
  await expect(chicken).toBeChecked();
  await expect(page.getByText("Hluboká pánev", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mám vše na stole" }).click();

  // 2. Prep.
  await expect(
    page.getByRole("heading", { name: "Nejdřív vše nakrájejte a odměřte" }),
  ).toBeVisible();
  const onion = page.getByRole("checkbox", {
    name: "Hotovo: Nakrájej cibuli nadrobno.",
  });
  await onion.click();
  await expect(onion).toBeChecked();
  await page.getByRole("button", { name: "Hotovo, začít vařit" }).click();

  // 3. Steps, with ingredients inline and a timer.
  await expect(page.getByText("Krok 1 z 4")).toBeVisible();
  await page.getByRole("button", { name: "Další krok" }).click();
  await expect(page.getByText("Krok 2 z 4")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Přidej kuře a opékej ho ze všech stran dozlatova.",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Kuřecí prsa" }),
  ).toContainText("300 g");
  const timer = page.getByRole("timer");
  await expect(timer).toHaveText("06:00");
  await page.getByRole("button", { name: "Spustit" }).click();
  await expect(page.getByRole("button", { name: "Pozastavit" })).toBeVisible();
  await expect(timer).not.toHaveText("06:00");

  // Ask the AI mid-step.
  await page.getByRole("button", { name: "Zeptat se AI" }).click();
  const chat = page.getByRole("dialog", { name: "Zeptat se AI" });
  await expect(
    chat.getByText("Ví, že jste v kroku 2 · Krémové kuřecí rizoto"),
  ).toBeVisible();
  await chat
    .getByRole("textbox", { name: "Napište dotaz…" })
    .fill(E2E_COOK_QUESTION);
  await chat.getByRole("button", { name: "Odeslat" }).click();
  await expect(chat.getByText("Nevadí. Rizoto zjemní parmazán")).toBeVisible();
  await chat.getByRole("button", { name: "Zavřít chat" }).click();

  // The timer keeps running on the next step.
  await page.getByRole("button", { name: "Další krok" }).click();
  await expect(page.getByText("Krok 3 z 4")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Běžící časovač: krok 2/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Další krok" }).click();
  await page.getByRole("button", { name: "Dokončit" }).click();

  // 4. Done: rate and deduct.
  await expect(
    page.getByRole("heading", { level: 1, name: "Dobrou chuť!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "4 hvězdičky" }).click();
  const deduct = page.getByRole("region", { name: "Odečíst ze zásob" });
  const row = (name: string) =>
    deduct.getByRole("listitem").filter({ hasText: name });
  await expect(row("Kuřecí prsa")).toContainText("zbyde 200 g");
  await expect(row("Rýže arborio")).toContainText("zbyde 340 g");
  await expect(row("Cibule")).toContainText("zbyde 2 ks");
  await expect(row("Olivový olej")).toContainText("neodečítat");
  // Used a bit more rice.
  await deduct.getByRole("button", { name: "Více: Rýže arborio" }).click();
  await expect(row("Rýže arborio")).toContainText("zbyde 325 g");
  await page.getByRole("button", { name: "Potvrdit odečet" }).click();

  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]+$/);
  await page.goto("/inventory");
  await expect(page.getByRole("button", { name: /Kuřecí prsa/ })).toContainText(
    "200 g",
  );
  await expect(
    page.getByRole("button", { name: /Rýže arborio/ }),
  ).toContainText("325 g");
  await expect(
    page.getByRole("button", { name: /Olivový olej/ }),
  ).toContainText("skoro plná láhev");
});
