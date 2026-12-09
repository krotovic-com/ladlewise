import { expect, test } from "@playwright/test";
import {
  E2E_HOST,
  E2E_PARTNER_EMAIL,
  latestLinkFor,
  signInWithEmailLink,
} from "./fixtures";

test("invites a partner who joins the household", async ({ page, browser }) => {
  await signInWithEmailLink(page, E2E_HOST.email);
  await page.goto("/settings");
  await page.getByRole("link", { name: /Domácnost a pozvánky/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Domácnost a pozvánky" }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "vy" }),
  ).toContainText(E2E_HOST.email);

  await page.getByLabel("E-mail").fill(E2E_PARTNER_EMAIL);
  await page.getByRole("button", { name: "Poslat pozvánku" }).click();
  await expect(page.getByRole("status")).toHaveText(
    `Pozvánka odeslána na ${E2E_PARTNER_EMAIL}.`,
  );
  await expect(
    page.getByRole("button", {
      name: `Zrušit pozvánku pro ${E2E_PARTNER_EMAIL}`,
    }),
  ).toBeVisible();
  const inviteLink = await latestLinkFor(E2E_PARTNER_EMAIL);
  expect(inviteLink).toMatch(/\/invite\//);

  // The partner opens the link on their own phone, signed out.
  const partner = await (await browser.newContext()).newPage();
  await partner.goto(inviteLink);
  await expect(
    partner.getByRole("heading", { level: 1, name: "Pozvánka do domácnosti" }),
  ).toBeVisible();
  await expect(
    partner.getByText(`Hostitel vás zve do domácnosti ${E2E_HOST.household}.`),
  ).toBeVisible();
  await partner.getByLabel("Vaše jméno").fill("Jana");
  await partner
    .getByRole("button", { name: "Poslat přihlašovací odkaz" })
    .click();
  await expect(partner.getByRole("status")).toContainText(E2E_PARTNER_EMAIL);

  await expect
    .poll(() => latestLinkFor(E2E_PARTNER_EMAIL))
    .not.toBe(inviteLink);
  await partner.goto(await latestLinkFor(E2E_PARTNER_EMAIL));
  await partner.getByRole("button", { name: "Přijmout pozvánku" }).click();
  await expect(partner).toHaveURL(/\/$/);

  await partner.goto("/settings");
  await expect(
    partner.getByRole("main").getByText(`${E2E_HOST.household} · 2 členové`),
  ).toBeVisible();

  // The host sees Jana as a member and no pending invitation.
  await page.reload();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Jana" }),
  ).toContainText(E2E_PARTNER_EMAIL);
  await expect(page.getByText("Čekající pozvánky")).toBeHidden();
});
