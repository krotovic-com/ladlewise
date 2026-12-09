import { describe, expect, it } from "vitest";
import {
  isPrivateAddress,
  PageError,
  parseRecipeUrl,
  recipeTextFromHtml,
} from "./fetch-page";

describe("isPrivateAddress", () => {
  it("blocks loopback, LAN and link-local addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "192.168.1.10",
      "172.20.0.5",
      "169.254.169.254",
      "::1",
      "fd00::1",
      "::ffff:127.0.0.1",
      "not-an-ip",
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });

  it("allows public addresses", () => {
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
    expect(isPrivateAddress("2606:4700::1111")).toBe(false);
  });
});

describe("parseRecipeUrl", () => {
  it("adds https:// when it is missing", () => {
    expect(parseRecipeUrl(" toprecepty.cz/recept/1 ").href).toBe(
      "https://toprecepty.cz/recept/1",
    );
  });

  it("rejects text that is not a URL", () => {
    expect(() => parseRecipeUrl("není to odkaz")).toThrow(PageError);
  });
});

describe("recipeTextFromHtml", () => {
  it("prefers schema.org Recipe data", () => {
    const html = `<html><head><script type="application/ld+json">
      {"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Recipe","name":"Svíčková","recipeIngredient":["800 g hovězí zadní"],"author":"x"}]}
      </script></head><body>Reklama</body></html>`;
    expect(JSON.parse(recipeTextFromHtml(html))).toEqual({
      name: "Svíčková",
      recipeIngredient: ["800 g hovězí zadní"],
    });
  });

  it("falls back to the visible text", () => {
    const html = `<html><head><title>Bábovka</title><style>p{}</style></head>
      <body><nav>Menu</nav><h1>Bábovka</h1><ul><li>250&nbsp;g mouky</li><li>3 vejce</li></ul>
      <script>track()</script></body></html>`;
    expect(recipeTextFromHtml(html)).toBe(
      "Bábovka\nBábovka\n250 g mouky\n3 vejce",
    );
  });
});
