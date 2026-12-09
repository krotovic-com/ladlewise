"use client";

import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button, buttonClass } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { pluralCategory } from "@/lib/i18n/format";
import {
  addItemAction,
  clearBoughtAction,
  removeItemAction,
  setBoughtAction,
  setQuantityAction,
} from "./actions";
import { CheckCircle } from "./check-circle";
import type { ShoppingRow, ShoppingSource } from "./server/list";
import type { ShoppingStrings } from "./strings";

const SECTIONS: ShoppingSource[] = ["recipe", "staple", "manual"];

function detail(row: ShoppingRow, strings: ShoppingStrings) {
  const reason = row.reason ? strings.reasons[row.reason] : "";
  return [row.quantity, row.recipeTitle, reason].filter(Boolean).join(" · ");
}

/** The shared shopping list (Figma frame 10). */
export function ShoppingView({
  items,
  lang,
  strings,
}: {
  items: ShoppingRow[];
  lang: string;
  strings: ShoppingStrings;
}) {
  const [rows, setOptimistic] = useOptimistic(
    items,
    (current, change: { id: string; bought: boolean }) =>
      current.map((r) =>
        r.id === change.id ? { ...r, bought: change.bought } : r,
      ),
  );
  const [, startTransition] = useTransition();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<ShoppingRow | null>(null);
  const [error, setError] = useState(false);

  const open = rows.filter((r) => !r.bought).length;
  const eyebrow = strings.count[pluralCategory(open, lang)].replace(
    "{count}",
    String(open),
  );

  function toggle(row: ShoppingRow, bought: boolean) {
    setError(false);
    startTransition(async () => {
      setOptimistic({ id: row.id, bought });
      try {
        await setBoughtAction(row.id, bought);
      } catch {
        setError(true);
      }
    });
  }

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-caption text-ink-muted font-medium">{eyebrow}</p>
          <h1 className="font-display text-h1 xl:text-display font-bold">
            {strings.title}
          </h1>
        </div>
        <button
          type="button"
          aria-label={strings.more}
          onClick={() => setMenu(true)}
          className="bg-cream text-ink flex rounded-full p-2.5"
        >
          <MaskIcon name="more" size={20} />
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-3.5 px-5 pt-2 pb-4 md:flex-row md:items-start md:gap-6 md:px-7 md:pb-7 xl:gap-7 xl:px-10 xl:pb-8">
        <section className="bg-turmeric text-ink flex flex-col gap-3 rounded-2xl p-4 md:order-last md:w-[300px] md:shrink-0 md:p-5 xl:w-[360px]">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-white">
              <MaskIcon name="receipt" size={22} />
            </span>
            <div className="flex flex-1 flex-col gap-0.5">
              <h2 className="font-display text-[15px] leading-5 font-semibold">
                {strings.scanTitle}
              </h2>
              <p className="text-small">{strings.scanText}</p>
            </div>
          </div>
          <Link href="/shopping/scan" className={buttonClass()}>
            {strings.scanCta}
          </Link>
        </section>

        <div className="flex min-w-0 flex-1 flex-col gap-3.5 md:gap-5">
          <AddItem strings={strings} onError={() => setError(true)} />

          {error && (
            <p role="alert" className="text-small text-tomato">
              {strings.failed}
            </p>
          )}

          {rows.length === 0 && (
            <p className="text-small text-ink-muted">{strings.empty}</p>
          )}

          {SECTIONS.map((source) => {
            const section = rows.filter((r) => r.source === source);
            if (section.length === 0) return null;
            return (
              <section
                key={source}
                aria-label={strings.sections[source]}
                className="flex flex-col gap-3.5"
              >
                <h2 className="text-caption text-ink-muted font-medium uppercase">
                  {strings.sections[source]}
                </h2>
                <ul className="flex flex-col">
                  {section.map((row) => {
                    const sub = detail(row, strings);
                    return (
                      <li
                        key={row.id}
                        className="border-line flex items-center gap-3 border-b py-3"
                      >
                        <button
                          type="button"
                          onClick={() => setEditing(row)}
                          className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
                        >
                          <span
                            className={`text-body ${row.bought ? "text-ink-muted line-through" : ""}`}
                          >
                            {row.name}
                          </span>
                          {sub && (
                            <span className="text-small text-ink-muted">
                              {sub}
                            </span>
                          )}
                        </button>
                        <CheckCircle
                          checked={row.bought}
                          label={`${strings.tick}: ${row.name}`}
                          onChange={(bought) => toggle(row, bought)}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      <BottomSheet
        open={menu}
        onClose={() => setMenu(false)}
        label={strings.more}
      >
        <Button
          variant="secondary"
          disabled={!rows.some((r) => r.bought)}
          onClick={async () => {
            setMenu(false);
            await clearBoughtAction();
          }}
        >
          {strings.clearBought}
        </Button>
      </BottomSheet>

      <BottomSheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        label={editing?.name ?? ""}
      >
        {editing && (
          <ItemSheet
            key={editing.id}
            row={editing}
            strings={strings}
            onDone={() => setEditing(null)}
            onError={() => setError(true)}
          />
        )}
      </BottomSheet>
    </>
  );
}

function AddItem({
  strings,
  onError,
}: {
  strings: ShoppingStrings;
  onError: () => void;
}) {
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const name = value.trim();
        if (!name) return;
        startTransition(async () => {
          try {
            await addItemAction(name);
            setValue("");
            inputRef.current?.focus();
          } catch {
            onError();
          }
        });
      }}
      className="border-line focus-within:border-basil flex items-center gap-2.5 rounded-[14px] border bg-white px-3.5 py-3"
    >
      <button
        type="submit"
        aria-label={strings.add}
        disabled={pending}
        className="text-ink-muted flex"
      >
        <MaskIcon name="plus" size={18} />
      </button>
      <input
        ref={inputRef}
        aria-label={strings.add}
        value={value}
        maxLength={120}
        disabled={pending}
        enterKeyHint="done"
        placeholder={strings.addPlaceholder}
        onChange={(e) => setValue(e.target.value)}
        className="text-body placeholder:text-ink-muted min-w-0 flex-1 bg-transparent outline-none"
      />
    </form>
  );
}

function ItemSheet({
  row,
  strings,
  onDone,
  onError,
}: {
  row: ShoppingRow;
  strings: ShoppingStrings;
  onDone: () => void;
  onError: () => void;
}) {
  const [quantity, setQuantity] = useState(row.quantity);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      try {
        await action();
        onDone();
      } catch {
        onError();
        onDone();
      }
    });
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <h2 className="font-display text-h2 font-bold">{row.name}</h2>
      <label className="text-small flex flex-col gap-1.5 font-semibold">
        {strings.quantity}
        <input
          value={quantity}
          maxLength={100}
          placeholder={strings.quantityPlaceholder}
          onChange={(e) => setQuantity(e.target.value)}
          className="text-body border-line h-11 rounded-md border bg-white px-3 font-normal"
        />
      </label>
      <Button
        disabled={pending}
        onClick={() => run(() => setQuantityAction(row.id, quantity))}
      >
        {strings.save}
      </Button>
      {!row.bought && (
        <button
          type="button"
          disabled={pending}
          className="text-body bg-tomato-soft text-tomato flex h-[52px] w-full items-center justify-center rounded-md font-semibold disabled:opacity-60"
          onClick={() => run(() => removeItemAction(row.id))}
        >
          {strings.remove}
        </button>
      )}
    </div>
  );
}
