import { expect, test } from "@playwright/test";
import { E2E_CHECKER, signInWithEmailLink } from "./fixtures";

test("checks the fridge against a photo and saves the changes", async ({
  page,
}) => {
  await signInWithEmailLink(page, E2E_CHECKER.email);
  await page.goto("/inventory/photo");
  await page.getByRole("link", { name: "Zkontrolovat zásoby fotkou" }).click();
  await expect(page).toHaveURL(/\/inventory\/check$/);
  await expect(page.getByRole("radio", { name: "Lednice" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // The photo page stays mounted but hidden after the soft navigation, so
  // look for the input inside the visible screen only.
  await page
    .getByRole("main")
    .getByTestId("photo-input")
    .setInputFiles("tests/fixtures/photos/fridge.jpg");
  const status = page.getByRole("status");
  await expect(status).toContainText("1 fotka · pokračujte na Hotovo");
  await page.getByRole("button", { name: /^Hotovo/ }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Co se změnilo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Použít změnu: Mléko" }),
  ).toBeChecked();
  await expect(page.getByText("10 ks → 4 ks")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Použít změnu: Máslo" }),
  ).toBeChecked();
  // The person knows the yogurt is hidden at the back: no change for it.
  await expect(page.getByText("Jogurt")).toBeHidden();

  await page.getByRole("button", { name: "Uložit změny (3)" }).click();
  await expect(page).toHaveURL(/\/inventory$/);
  // The list read before saving stays mounted but hidden, so only look at
  // visible rows.
  await expect(page.getByRole("button", { name: /^Máslo/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Mléko/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Vejce/ })).toContainText(
    "4 ks",
  );
});
