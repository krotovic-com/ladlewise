"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { formatAmount, type UnitStrings } from "@/features/recipes/amount";
import { pluralCategory } from "@/lib/i18n/format";
import { finishCookingAction } from "./actions";
import { leftAfter, usedStep } from "./leftover";
import type { DeductRow } from "./server/cook";
import type { CookStrings } from "./strings";

type RowState = { checked: boolean; used: number | null };

/** Small amounts we cannot subtract are not deducted unless asked. */
const SMALL = new Set(["tsp", "tbsp", "pinch", "to_taste"]);

function initial(row: DeductRow): RowState {
  const computable = leftAfter(row.have, row.amount, row.unit) != null;
  return {
    checked: computable || !SMALL.has(row.unit ?? ""),
    used: computable ? row.amount : null,
  };
}

/**
 * The end of cooking (Figma 17): rate the dish and take what was used out
 * of the inventory.
 */
export function DoneScreen({
  sessionId,
  rows,
  initialRating,
  lang,
  strings,
  units,
}: {
  sessionId: string;
  rows: DeductRow[];
  initialRating: number | null;
  lang: string;
  strings: CookStrings["done"];
  units: UnitStrings;
}) {
  const [rating, setRating] = useState<number | null>(initialRating);
  const [state, setState] = useState<RowState[]>(() => rows.map(initial));
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const left = (row: DeductRow, s: RowState) =>
    s.used == null ? "" : (leftAfter(row.have, s.used, row.unit) ?? "");

  function finish(deduct: boolean) {
    setFailed(false);
    startTransition(async () => {
      try {
        await finishCookingAction(sessionId, {
          rating,
          used: deduct
            ? rows
                .map((row, i) => ({ row, s: state[i]! }))
                .filter(({ s }) => s.checked)
                .map(({ row, s }) => ({
                  inventoryItemId: row.inventoryItemId,
                  quantityLeft: left(row, s),
                }))
            : [],
        });
      } catch (error) {
        // redirect() is thrown as an error; let Next handle it.
        if (error && typeof error === "object" && "digest" in error)
          throw error;
        setFailed(true);
      }
    });
  }

  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <div className="flex flex-1 flex-col gap-3.5 px-5 pt-5 pb-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:items-center md:gap-8 md:px-7 md:py-8 xl:grid-cols-[minmax(0,1fr)_520px] xl:px-10">
        <div className="flex flex-col items-center gap-2.5 md:gap-4">
          <span className="bg-turmeric flex size-[72px] items-center justify-center rounded-full md:size-24">
            <MaskIcon name="check" size={36} />
          </span>
          <h1 className="font-display text-h1 xl:text-display font-bold">
            {strings.title}
          </h1>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((stars) => (
              <button
                key={stars}
                type="button"
                aria-label={strings.stars[pluralCategory(stars, lang)].replace(
                  "{count}",
                  String(stars),
                )}
                aria-pressed={rating === stars}
                onClick={() => setRating(rating === stars ? null : stars)}
                className="text-mustard flex"
              >
                <MaskIcon
                  name={(rating ?? 0) >= stars ? "star-filled" : "star"}
                  size={28}
                  className={(rating ?? 0) >= stars ? "" : "opacity-60"}
                />
              </button>
            ))}
          </div>
          <p className="text-small text-ink-muted text-center">
            {strings.rate}
          </p>
        </div>

        <section
          aria-labelledby="deduct"
          className="border-line flex flex-col gap-1 rounded-2xl border p-4 md:p-6"
        >
          <h2
            id="deduct"
            className="font-display text-[15px] leading-5 font-semibold"
          >
            {strings.deductTitle}
          </h2>
          <p className="text-small text-ink-muted">
            {rows.length > 0 ? strings.deductHint : strings.nothing}
          </p>
          <ul className="flex flex-col">
            {rows.map((row, i) => {
              const s = state[i]!;
              const update = (next: Partial<RowState>) =>
                setState((all) =>
                  all.map((v, j) => (j === i ? { ...v, ...next } : v)),
                );
              const rest = left(row, s);
              const detail = !s.checked
                ? strings.notUsed
                : rest
                  ? strings.left.replace("{quantity}", rest)
                  : strings.usedUp;
              const step =
                s.used != null ? usedStep(row.amount ?? 0, row.unit) : 0;
              return (
                <li
                  key={row.inventoryItemId}
                  className="flex items-center gap-2.5 py-2.5"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={s.checked}
                    aria-label={row.name}
                    onClick={() => update({ checked: !s.checked })}
                    className="flex shrink-0"
                  >
                    <span
                      className={`flex size-6 items-center justify-center rounded-full ${
                        s.checked
                          ? "bg-basil text-white"
                          : "border-line border-2"
                      }`}
                    >
                      {s.checked && <MaskIcon name="check" size={14} />}
                    </span>
                  </button>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-small font-semibold">{row.name}</span>
                    <span className="text-caption text-ink-muted font-medium">
                      {detail}
                    </span>
                  </span>
                  {s.used != null && (
                    <span className="border-line flex items-center gap-2 rounded-full border px-1.5 py-1">
                      <button
                        type="button"
                        aria-label={`${strings.less}: ${row.name}`}
                        disabled={!s.checked || s.used <= 0}
                        onClick={() =>
                          update({
                            used: Math.max(
                              0,
                              Math.round((s.used! - step) * 10) / 10,
                            ),
                          })
                        }
                        className="flex disabled:opacity-40"
                      >
                        <MaskIcon name="minus" size={16} />
                      </button>
                      <span className="text-small font-semibold whitespace-nowrap">
                        {formatAmount(
                          { amount: s.used, unit: row.unit, note: "" },
                          1,
                          lang,
                          units,
                        )}
                      </span>
                      <button
                        type="button"
                        aria-label={`${strings.more}: ${row.name}`}
                        disabled={!s.checked}
                        onClick={() =>
                          update({
                            used: Math.round((s.used! + step) * 10) / 10,
                          })
                        }
                        className="flex disabled:opacity-40"
                      >
                        <MaskIcon name="plus" size={16} />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        {failed && (
          <p role="alert" className="text-small text-tomato md:col-start-2">
            {strings.failed}
          </p>
        )}
      </div>
      <footer className="border-line sticky bottom-0 flex flex-col gap-2.5 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))] md:flex-row-reverse md:justify-start md:px-7 md:pb-5 xl:px-10">
        <Button
          className="md:w-auto md:min-w-[280px]"
          disabled={pending}
          onClick={() => finish(true)}
        >
          {strings.confirm}
        </Button>
        <Button
          variant="ghost"
          className="md:w-auto"
          disabled={pending}
          onClick={() => finish(false)}
        >
          {strings.skip}
        </Button>
      </footer>
    </main>
  );
}
