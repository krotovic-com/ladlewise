import { expect, test } from "@playwright/test";
import { E2E_CHEF, signInWithEmailLink } from "./fixtures";

test("suggests recipes from the inventory and saves one to the cookbook", async ({
  page,
}) => {
  await signInWithEmailLink(page, E2E_CHEF.email);

  // Home: what expires soon, and a way to recipe ideas.
  const soon = page.getByRole("region", { name: "Spotřebujte brzy" });
  await expect(soon.getByRole("listitem")).toHaveCount(3);
  await expect(soon.getByRole("listitem").first()).toContainText("Kuřecí prsa");
  await expect(soon.getByRole("listitem").first()).toContainText("zítra");
  await page.getByRole("link", { name: "Navrhnout recepty" }).click();

  // Ideas from the (replayed) recipe model.
  await expect(
    page.getByRole("heading", { level: 1, name: "Co uvařit?" }),
  ).toBeVisible();
  await expect(page.getByText("Ze 5 položek v zásobách")).toBeVisible();
  const rizoto = page.getByRole("link", {
    name: /Krémové kuřecí rizoto se špenátem/,
  });
  await expect(rizoto).toContainText("35 min · Snadné · 2 porce");
  await expect(rizoto).toContainText(
    "Spotřebuje: Kuřecí prsa, Rýže arborio, Baby špenát, Smetana na vaření, Cibule",
  );
  await expect(rizoto).toContainText("Chybí: Parmazán");
  await expect(
    page.getByRole("link", { name: /Kuře se špenátem na smetaně/ }),
  ).toContainText("Chybí: Česnek (lze vynechat)");
  await rizoto.click();

  // Detail: ingredients against the inventory, then the written steps.
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Krémové kuřecí rizoto se špenátem",
    }),
  ).toBeVisible();
  await expect(page.getByText("5 z 6 máte")).toBeVisible();
  await expect(page.getByText("Široký hrnec · Prkénko a nůž")).toBeVisible();
  await expect(page.getByText("Nastrouhej 40 g parmazánu.")).toBeVisible();
  await expect(page.getByText("⏱ 18 min")).toBeVisible();

  await page.getByRole("button", { name: "Více porcí" }).click();
  await expect(page.getByText("3 porce")).toBeVisible();
  const ingredients = page.getByRole("region", { name: "Suroviny" });
  await expect(
    ingredients.getByRole("listitem").filter({ hasText: "Kuřecí prsa" }),
  ).toContainText("450 g");

  await page.getByRole("button", { name: "+ Do nákupu: Parmazán" }).click();
  await expect(
    ingredients.getByRole("listitem").filter({ hasText: "Parmazán" }),
  ).toContainText("V nákupu");

  await page.getByRole("button", { name: "Uložit do kuchařky" }).click();
  await expect(
    page.getByRole("button", { name: "V kuchařce ✓" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ohodnotit recept" }).click();
  await page.getByRole("button", { name: "5 hvězdiček" }).click();

  // The cookbook lists it with its rating.
  await page.getByRole("link", { name: "Zpět" }).click();
  await expect(page).toHaveURL(/\/recipes\/cookbook$/);
  const saved = page.getByRole("link", {
    name: /Krémové kuřecí rizoto se špenátem/,
  });
  await expect(saved).toContainText("5,0");
  await page.getByRole("button", { name: "Do 30 min" }).click();
  await expect(saved).toBeHidden();
  await page.getByRole("button", { name: "Vše" }).click();
  await expect(saved).toBeVisible();
});
