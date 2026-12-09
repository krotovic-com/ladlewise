import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const E2E_OUTBOX = path.resolve(".e2e-outbox");
export const E2E_OWNER = {
  email: "e2e-owner@example.com",
  name: "Testovací kuchař",
  household: "E2E domácnost",
};

/** Has its own household with an API key, for the inventory tests. */
export const E2E_COOK = {
  email: "e2e-cook@example.com",
  name: "Kuchař Zásob",
  household: "E2E zásoby",
};
export const E2E_AUTH_SECRET = "e2e-only-secret-0123456789abcdefghijkl";

type OutboxEmail = { to: string; subject: string; text: string };

/** Waits for the newest email to `to` in the outbox and returns its link. */
export async function latestLinkFor(to: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const files = (await readdir(E2E_OUTBOX).catch(() => []))
          .sort()
          .reverse();
        for (const file of files) {
          const email = JSON.parse(
            await readFile(path.join(E2E_OUTBOX, file), "utf8"),
          ) as OutboxEmail;
          if (email.to === to) {
            link = email.text.match(/https?:\/\/\S+/)?.[0];
            return link;
          }
        }
        return undefined;
      },
      { timeout: 10_000 },
    )
    .toBeDefined();
  return link!;
}

/** Signs in through the email link flow, starting on /sign-in. */
export async function signInWithEmailLink(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Poslat odkaz na e-mail" }).click();
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Poslat odkaz", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(email);
  await page.goto(await latestLinkFor(email));
}
