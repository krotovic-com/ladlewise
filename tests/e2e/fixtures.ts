import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const E2E_OUTBOX = path.resolve(".e2e-outbox");
export const E2E_OWNER = {
  email: "e2e-owner@example.com",
  name: "Testovací kuchař",
  household: "E2E domácnost",
};

/**
 * Look at the tablet and desktop layouts (responsive.spec.ts) and the phone
 * camera (camera.spec.ts), one account per project so they can sign in at
 * the same time. Seeded like the chef.
 */
export const E2E_VIEWERS = {
  phone: {
    email: "e2e-phone@example.com",
    name: "Telefon Kuchař",
    household: "E2E telefon",
  },
  tablet: {
    email: "e2e-tablet@example.com",
    name: "Tablet Kuchař",
    household: "E2E tablet",
  },
  desktop: {
    email: "e2e-desktop@example.com",
    name: "Desktop Kuchař",
    household: "E2E desktop",
  },
} as const;

/** Has its own household with an API key, for the inventory tests. */
export const E2E_COOK = {
  email: "e2e-cook@example.com",
  name: "Kuchař Zásob",
  household: "E2E zásoby",
};
/** Has a stocked inventory and an API key, for the recipe tests. */
export const E2E_CHEF = {
  email: "e2e-chef@example.com",
  name: "Šéfkuchař",
  household: "E2E recepty",
};

/** Has a shopping list and an API key, for the shopping tests. */
/** Sets up a taste profile and kitchen equipment from an empty start. */
export const E2E_TASTER = {
  email: "e2e-taster@example.com",
  name: "Ochutnávač",
  household: "E2E chutě",
};

/** Invites E2E_PARTNER into their household. */
export const E2E_HOST = {
  email: "e2e-host@example.com",
  name: "Hostitel",
  household: "E2E sdílená",
};
export const E2E_PARTNER_EMAIL = "e2e-partner@example.com";

/** Checks the fridge against a photo (tests/fixtures/photos/fridge.jpg). */
export const E2E_CHECKER = {
  email: "e2e-checker@example.com",
  name: "Kontrolor",
  household: "E2E kontrola",
};
export const E2E_CHECKER_FRIDGE = [
  { name: "Jogurt", quantity: "2 ks" },
  { name: "Mléko", quantity: "1 l" },
  { name: "Vejce", quantity: "10 ks" },
];

export const E2E_SHOPPER = {
  email: "e2e-shopper@example.com",
  name: "Nakupující",
  household: "E2E nákup",
};

/**
 * The shopper's list, in order. The recorded scan of
 * tests/fixtures/photos/receipt.jpg matches the first two.
 */
export const E2E_SHOPPING_LIST = [
  { name: "Máslo", source: "manual" },
  { name: "Cherry rajčata", source: "manual" },
  { name: "Koriandr", source: "manual" },
  { name: "Olivový olej", source: "staple" },
] as const;

/** Has one recipe with steps and a stocked inventory, for cook mode. */
export const E2E_HOMECOOK = {
  email: "e2e-homecook@example.com",
  name: "Domácí kuchař",
  household: "E2E vaření",
};

export const E2E_COOK_RECIPE = {
  title: "Krémové kuřecí rizoto",
  intro: "Rychlé rizoto z toho, co je doma.",
  totalMinutes: 40,
  difficulty: "easy",
  servings: 2,
  ingredients: [
    {
      name: "Kuřecí prsa",
      amount: 300,
      unit: "g",
      note: "",
      optional: false,
      staple: false,
    },
    {
      name: "Rýže arborio",
      amount: 160,
      unit: "g",
      note: "",
      optional: false,
      staple: false,
    },
    {
      name: "Cibule",
      amount: 1,
      unit: "pcs",
      note: "",
      optional: false,
      staple: false,
    },
    {
      name: "Olivový olej",
      amount: 2,
      unit: "tbsp",
      note: "",
      optional: false,
      staple: true,
    },
    {
      name: "Parmazán",
      amount: 40,
      unit: "g",
      note: "",
      optional: false,
      staple: false,
    },
  ],
  steps: [
    { phase: "table", text: "Hluboká pánev", timerSeconds: null },
    { phase: "table", text: "Prkénko a nůž", timerSeconds: null },
    { phase: "prep", text: "Nakrájej cibuli nadrobno.", timerSeconds: null },
    {
      phase: "prep",
      text: "Nakrájej kuřecí prsa na kostky.",
      timerSeconds: null,
    },
    {
      phase: "cook",
      text: "Na oleji osmahni cibuli dosklovata.",
      timerSeconds: null,
    },
    {
      phase: "cook",
      text: "Přidej kuře a opékej ho ze všech stran dozlatova.",
      timerSeconds: 360,
    },
    {
      phase: "cook",
      text: "Přisyp rýži a vař ji doměkka, postupně podlévej vývarem.",
      timerSeconds: 1080,
    },
    { phase: "cook", text: "Vmíchej parmazán a podávej.", timerSeconds: null },
  ],
} as const;

/** The home cook's inventory. */
export const E2E_HOMECOOK_PANTRY = [
  { name: "Kuřecí prsa", quantity: "500 g", location: "fridge" },
  { name: "Rýže arborio", quantity: "500 g", location: "pantry" },
  { name: "Cibule", quantity: "3 ks", location: "pantry" },
  { name: "Olivový olej", quantity: "skoro plná láhev", location: "pantry" },
] as const;

/** The question the cook mode test asks the AI (recorded answer). */
export const E2E_COOK_QUESTION = "Nemám smetanu. Vadí to?";

/** The chef's inventory; expiry is days from today. */
export const E2E_CHEF_PANTRY = [
  { name: "Kuřecí prsa", quantity: "cca 500 g", location: "fridge", days: 1 },
  { name: "Baby špenát", quantity: "1 balení", location: "fridge", days: 2 },
  {
    name: "Smetana na vaření",
    quantity: "200 ml",
    location: "fridge",
    days: 3,
  },
  { name: "Rýže arborio", quantity: "500 g", location: "pantry", days: null },
  { name: "Cibule", quantity: "3 ks", location: "pantry", days: null },
] as const;

/** A local page the recipe import reads (served by the global setup). */
export const E2E_PAGES_PORT = 3199;
export const E2E_RECIPE_URL = `http://127.0.0.1:${E2E_PAGES_PORT}/recept/svickova`;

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
