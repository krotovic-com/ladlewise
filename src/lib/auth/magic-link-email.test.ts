import { describe, expect, it } from "vitest";
import { cs, type UiKey } from "@/lib/i18n/strings/cs";
import { magicLinkEmail } from "./magic-link-email";

const t = (key: UiKey) => cs[key];

describe("magicLinkEmail", () => {
  it("builds a Czech email with the link in text and HTML", () => {
    const url =
      "https://app.example.com/api/auth/magic-link/verify?token=abc&callbackURL=/";
    const email = magicLinkEmail(t, "a@example.com", url);

    expect(email.to).toBe("a@example.com");
    expect(email.subject).toBe("Přihlášení do Ladlewise");
    expect(email.text).toContain(url);
    expect(email.html).toContain(
      'href="https://app.example.com/api/auth/magic-link/verify?token=abc&amp;callbackURL=/"',
    );
  });
});
