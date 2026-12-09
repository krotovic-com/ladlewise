import { readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { eq } from "drizzle-orm";
import { addItems, ingredientIdFor } from "@/features/inventory/server/items";
import { seedOwner } from "@/lib/auth/seed-owner";
import { deleteRecipe } from "@/lib/catalog/recipes";
import { addDays, HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { createDb } from "@/lib/db/client";
import {
  aiSettings,
  aiUsage,
  equipment,
  inventoryItem,
  invitation,
  passkey,
  recipe,
  session,
  shoppingItem,
  user,
  userSettings,
} from "@/lib/db/schema";
import { encryptionKey } from "@/lib/ai/crypto";
import { saveApiKey } from "@/lib/ai/settings";
import { replayTransport } from "@/lib/ai/transport";
import {
  E2E_AUTH_SECRET,
  E2E_CHEF,
  E2E_VIEWERS,
  E2E_CHEF_PANTRY,
  E2E_COOK,
  E2E_OUTBOX,
  E2E_OWNER,
  E2E_PAGES_PORT,
  E2E_SHOPPER,
  E2E_TASTER,
  E2E_HOST,
  E2E_CHECKER,
  E2E_CHECKER_FRIDGE,
  E2E_PARTNER_EMAIL,
  E2E_SHOPPING_LIST,
  E2E_COOK_RECIPE,
  E2E_HOMECOOK,
  E2E_HOMECOOK_PANTRY,
} from "./fixtures";
import { addImportedRecipe, setSaved } from "@/features/recipes/server/recipes";

/** Serves tests/fixtures/pages/<name>.html at /recept/<name>. */
export async function servePages(): Promise<Server> {
  const server = createServer(async (request, response) => {
    const name = request.url?.match(/^\/recept\/([a-z-]+)$/)?.[1];
    const html = name
      ? await readFile(
          path.resolve("tests/fixtures/pages", `${name}.html`),
        ).catch(() => null)
      : null;
    if (!html) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(html);
  });
  await new Promise<void>((resolve) =>
    server.listen(E2E_PAGES_PORT, "127.0.0.1", resolve),
  );
  return server;
}

/** Seeds the e2e owner account, resets its passkeys and empties the outbox. */
export default async function globalSetup() {
  await rm(E2E_OUTBOX, { recursive: true, force: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set for e2e tests");
  const { db, pool } = createDb(url);
  const { userId, householdId } = await seedOwner(db, E2E_OWNER);
  // Start every run without passkeys or sessions so reruns behave the same.
  await db.delete(passkey).where(eq(passkey.userId, userId));
  await db.delete(session).where(eq(session.userId, userId));
  // No API key yet, and 3,20 € already spent this month (as in the design).
  await db.delete(aiSettings).where(eq(aiSettings.householdId, householdId));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, householdId));
  await db.insert(aiUsage).values({
    householdId,
    userId,
    useCase: "recipe_ideas",
    model: "claude-sonnet-5-5",
    inputTokens: 1000,
    outputTokens: 500,
    costEur: 3.2,
  });

  // The cook starts with an empty inventory and a (replayed) API key.
  const cook = await seedOwner(db, E2E_COOK);
  await db.delete(session).where(eq(session.userId, cook.userId));
  await db
    .delete(inventoryItem)
    .where(eq(inventoryItem.householdId, cook.householdId));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, cook.householdId));
  await saveApiKey(db, cook.householdId, "sk-ant-e2e-cook-key-0000-c00k", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });

  await seedChef(db);
  for (const viewer of Object.values(E2E_VIEWERS)) await seedViewer(db, viewer);
  await seedShopper(db);
  await seedHomecook(db);
  await seedTaster(db);
  await seedHost(db);
  await seedChecker(db);
  await pool.end();

  const pages = await servePages();
  return async () => {
    await new Promise((resolve) => pages.close(resolve));
  };
}

/**
 * The chef starts with a fixed inventory (expiry relative to today, so the
 * recorded recipe prompt stays the same), no recipes and a replayed key.
 */
export async function seedChef(db: ReturnType<typeof createDb>["db"]) {
  const chef = await seedOwner(db, E2E_CHEF);
  const hh = chef.householdId;
  await db.delete(session).where(eq(session.userId, chef.userId));
  await db.delete(userSettings).where(eq(userSettings.userId, chef.userId));
  await db.delete(shoppingItem).where(eq(shoppingItem.householdId, hh));
  for (const { id } of await db
    .select({ id: recipe.id })
    .from(recipe)
    .where(eq(recipe.householdId, hh))) {
    await deleteRecipe(db, id);
  }
  await db.delete(inventoryItem).where(eq(inventoryItem.householdId, hh));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, hh));
  const today = todayIn(HOME_TIME_ZONE);
  await addItems(
    db,
    { householdId: hh, userId: chef.userId, lang: "cs" },
    E2E_CHEF_PANTRY.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      location: item.location,
      expiresOn: item.days == null ? null : addDays(today, item.days),
      expirySource: item.days == null ? null : ("user" as const),
    })),
  );
  await saveApiKey(db, hh, "sk-ant-e2e-chef-key-0000-chef", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  return { ...chef, today };
}

/**
 * A viewer gets the chef's inventory, the cook-mode recipe (saved, with
 * steps) and the shopper's list.
 */
export async function seedViewer(
  db: ReturnType<typeof createDb>["db"],
  who: { email: string; name: string; household: string },
) {
  const viewer = await seedOwner(db, who);
  const hh = viewer.householdId;
  const scope = { householdId: hh, userId: viewer.userId, lang: "cs" };
  await db.delete(session).where(eq(session.userId, viewer.userId));
  await db.delete(shoppingItem).where(eq(shoppingItem.householdId, hh));
  for (const { id } of await db
    .select({ id: recipe.id })
    .from(recipe)
    .where(eq(recipe.householdId, hh))) {
    await deleteRecipe(db, id);
  }
  await db.delete(inventoryItem).where(eq(inventoryItem.householdId, hh));
  const today = todayIn(HOME_TIME_ZONE);
  await addItems(
    db,
    scope,
    E2E_CHEF_PANTRY.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      location: item.location,
      expiresOn: item.days == null ? null : addDays(today, item.days),
      expirySource: item.days == null ? null : ("user" as const),
    })),
  );
  const { steps, ...data } = E2E_COOK_RECIPE;
  const recipeId = await addImportedRecipe(
    db,
    scope,
    { ...data, ingredients: data.ingredients.map((i) => ({ ...i })) },
    steps.map((s) => ({ ...s })),
    "https://example.com/rizoto",
  );
  await setSaved(db, hh, recipeId, true);
  for (const item of E2E_SHOPPING_LIST) {
    await db.insert(shoppingItem).values({
      householdId: hh,
      ingredientId: await ingredientIdFor(db, item.name, "cs"),
      source: item.source,
      reason: item.source === "staple" ? "running_low" : null,
      createdBy: viewer.userId,
    });
  }
  await saveApiKey(db, hh, "sk-ant-e2e-viewer-key-0000-view", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  return { ...viewer, recipeId };
}

/** The shopper starts with a fixed list, an empty inventory and a key. */
export async function seedShopper(db: ReturnType<typeof createDb>["db"]) {
  const shopper = await seedOwner(db, E2E_SHOPPER);
  const hh = shopper.householdId;
  await db.delete(session).where(eq(session.userId, shopper.userId));
  await db.delete(shoppingItem).where(eq(shoppingItem.householdId, hh));
  await db.delete(inventoryItem).where(eq(inventoryItem.householdId, hh));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, hh));
  const start = Date.now() - 60_000;
  for (const [i, item] of E2E_SHOPPING_LIST.entries()) {
    await db.insert(shoppingItem).values({
      householdId: hh,
      ingredientId: await ingredientIdFor(db, item.name, "cs"),
      source: item.source,
      reason: item.source === "staple" ? "running_low" : null,
      createdBy: shopper.userId,
      // Distinct times keep the list order (and the recorded prompt) fixed.
      createdAt: new Date(start + i * 1000),
    });
  }
  await saveApiKey(db, hh, "sk-ant-e2e-shopper-key-0000-shop", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  return shopper;
}

/** The home cook has one recipe with steps and the inventory for it. */
export async function seedHomecook(db: ReturnType<typeof createDb>["db"]) {
  const homecook = await seedOwner(db, E2E_HOMECOOK);
  const hh = homecook.householdId;
  const scope = { householdId: hh, userId: homecook.userId, lang: "cs" };
  await db.delete(session).where(eq(session.userId, homecook.userId));
  await db.delete(shoppingItem).where(eq(shoppingItem.householdId, hh));
  for (const { id } of await db
    .select({ id: recipe.id })
    .from(recipe)
    .where(eq(recipe.householdId, hh))) {
    await deleteRecipe(db, id);
  }
  await db.delete(inventoryItem).where(eq(inventoryItem.householdId, hh));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, hh));
  const { steps, ...data } = E2E_COOK_RECIPE;
  const recipeId = await addImportedRecipe(
    db,
    scope,
    {
      ...data,
      ingredients: data.ingredients.map((i) => ({ ...i })),
    },
    steps.map((s) => ({ ...s })),
    "https://example.com/rizoto",
  );
  await setSaved(db, hh, recipeId, true);
  await addItems(
    db,
    scope,
    E2E_HOMECOOK_PANTRY.map((item) => ({
      ...item,
      expiresOn: null,
      expirySource: null,
    })),
  );
  await saveApiKey(db, hh, "sk-ant-e2e-homecook-key-0000-cook", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  return { ...homecook, recipeId };
}

/** The taster has no taste profile, no equipment and a replayed key. */
export async function seedTaster(db: ReturnType<typeof createDb>["db"]) {
  const taster = await seedOwner(db, E2E_TASTER);
  const hh = taster.householdId;
  await db.delete(session).where(eq(session.userId, taster.userId));
  await db.delete(userSettings).where(eq(userSettings.userId, taster.userId));
  await db.delete(equipment).where(eq(equipment.householdId, hh));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, hh));
  await saveApiKey(db, hh, "sk-ant-e2e-taster-key-0000-tast", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  return taster;
}

/** The host's household has only the host: no invitations, no partner. */
export async function seedHost(db: ReturnType<typeof createDb>["db"]) {
  await db.delete(user).where(eq(user.email, E2E_PARTNER_EMAIL));
  const host = await seedOwner(db, E2E_HOST);
  await db.delete(session).where(eq(session.userId, host.userId));
  await db
    .delete(invitation)
    .where(eq(invitation.organizationId, host.householdId));
  return host;
}

/** The checker has three fridge items and a replayed key. */
export async function seedChecker(db: ReturnType<typeof createDb>["db"]) {
  const checker = await seedOwner(db, E2E_CHECKER);
  const hh = checker.householdId;
  await db.delete(session).where(eq(session.userId, checker.userId));
  await db.delete(inventoryItem).where(eq(inventoryItem.householdId, hh));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, hh));
  for (const item of E2E_CHECKER_FRIDGE) {
    await db.insert(inventoryItem).values({
      householdId: hh,
      ingredientId: await ingredientIdFor(db, item.name, "cs"),
      quantity: item.quantity,
      location: "fridge",
      addedBy: checker.userId,
    });
  }
  await saveApiKey(db, hh, "sk-ant-e2e-checker-key-0000-chck", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  return checker;
}
