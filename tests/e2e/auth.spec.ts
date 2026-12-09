import { expect, test } from "@playwright/test";
import { E2E_OWNER, signInWithEmailLink } from "./fixtures";

// Tests share one account, so run them in order.
test.describe.configure({ mode: "serial" });

test("signed-out visitors land on the sign-in screen", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Přihlášení" })).toBeVisible();
  await expect(page.getByTestId("tagline")).toContainText(
    "Vaříte z toho, co máte doma",
  );
  await expect(
    page.getByRole("button", { name: "Přihlásit se pomocí passkey" }),
  ).toBeVisible();
});

test("an unknown email gets the same answer but no account", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Poslat odkaz na e-mail" }).click();
  await page.getByLabel("E-mail").fill("nobody@example.com");
  await page.getByRole("button", { name: "Poslat odkaz", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("nobody@example.com");
});

test("an expired or reused link shows an error", async ({ page }) => {
  await page.goto(
    "/api/auth/magic-link/verify?token=bogus&callbackURL=/&errorCallbackURL=/sign-in?error=link",
  );
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText(
    "Odkaz pro přihlášení už neplatí",
  );
});

test("owner signs in by email link, adds a passkey, and signs back in with it", async ({
  page,
}) => {
  // A virtual authenticator stands in for the phone's passkey storage.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  await signInWithEmailLink(page, E2E_OWNER.email);
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", {
      name: new RegExp(`^Dobr(é ráno|ý den|ý večer), ${E2E_OWNER.name}$`),
    }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Přidat passkey" }).click();
  await expect(
    page.getByRole("heading", { name: "Přidejte si passkey" }),
  ).toBeHidden();

  await page
    .getByRole("navigation", { name: "Hlavní navigace" })
    .getByRole("link", { name: "Nastavení" })
    .click();
  await page.getByRole("button", { name: "Odhlásit se" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page
    .getByRole("button", { name: "Přihlásit se pomocí passkey" })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", {
      name: new RegExp(`^Dobr(é ráno|ý den|ý večer), ${E2E_OWNER.name}$`),
    }),
  ).toBeVisible();
});
