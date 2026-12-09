import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { translations } from "@/lib/db/schema";
import { seedUiStrings } from "@/lib/i18n/seed";
import { TranslationStore } from "@/lib/i18n/store";
import { cs } from "@/lib/i18n/strings/cs";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await db.delete(translations);
  await seedUiStrings(db);
});

describe("seedUiStrings", () => {
  it("writes every Czech UI string with origin seed", async () => {
    const rows = await db.select().from(translations);
    expect(rows).toHaveLength(Object.keys(cs).length);
    expect(rows.every((r) => r.lang === "cs" && r.origin === "seed")).toBe(
      true,
    );
  });

  it("keeps strings that a person edited", async () => {
    await db
      .update(translations)
      .set({ value: "Můj název", origin: "user" })
      .where(
        and(eq(translations.key, "ui.app.name"), eq(translations.lang, "cs")),
      );

    await seedUiStrings(db);

    const [row] = await db
      .select()
      .from(translations)
      .where(eq(translations.key, "ui.app.name"));
    expect(row?.value).toBe("Můj název");
  });

  it("removes seeded keys that no longer exist", async () => {
    await db.insert(translations).values({
      key: "ui.old.key",
      lang: "cs",
      value: "Staré",
      origin: "seed",
    });

    await seedUiStrings(db);

    const rows = await db
      .select()
      .from(translations)
      .where(eq(translations.key, "ui.old.key"));
    expect(rows).toHaveLength(0);
  });
});

describe("TranslationStore", () => {
  it("translates UI keys with params", async () => {
    const t = await new TranslationStore(db).translator("cs");
    expect(t("ui.home.greeting.day", { name: "Lukáši" })).toBe(
      "Dobrý den, Lukáši",
    );
  });

  it("falls back to Czech for a missing language row", async () => {
    await db.insert(translations).values({
      key: "ui.app.tagline",
      lang: "en",
      value: "Cook from what you have.",
      origin: "user",
    });

    const t = await new TranslationStore(db).translator("en");
    expect(t("ui.app.tagline")).toBe("Cook from what you have.");
    expect(t("ui.common.loading")).toBe(cs["ui.common.loading"]);
  });

  it("reloads the cache when a string changes", async () => {
    let now = 0;
    const store = new TranslationStore(db, { recheckMs: 1000, now: () => now });
    expect((await store.translator("cs"))("ui.app.name")).toBe("Ladlewise");

    await db
      .update(translations)
      .set({ value: "Naběračka", updatedAt: new Date(Date.now() + 60_000) })
      .where(eq(translations.key, "ui.app.name"));

    // Still cached until the recheck interval passes.
    expect((await store.translator("cs"))("ui.app.name")).toBe("Ladlewise");
    now = 1001;
    expect((await store.translator("cs"))("ui.app.name")).toBe("Naběračka");
  });

  it("looks up data texts with fallback to Czech", async () => {
    await db.insert(translations).values([
      { key: "recipe.r1.title", lang: "cs", value: "Guláš", origin: "ai" },
      {
        key: "recipe.r1.step.1",
        lang: "cs",
        value: "Nakrájejte cibuli.",
        origin: "ai",
      },
      {
        key: "recipe.r1.step.1",
        lang: "en",
        value: "Chop the onion.",
        origin: "machine_translated",
      },
    ]);

    const texts = await new TranslationStore(db).texts(
      ["recipe.r1.title", "recipe.r1.step.1", "recipe.r1.step.2"],
      "en",
    );
    expect(Object.fromEntries(texts)).toEqual({
      "recipe.r1.title": "Guláš",
      "recipe.r1.step.1": "Chop the onion.",
    });
  });
});
