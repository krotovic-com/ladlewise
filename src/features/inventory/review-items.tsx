"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ChipButton, chipClass } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { pluralCategory } from "@/lib/i18n/format";
import { expiryLabel, type ExpiryStrings } from "./expiry";
import { addQuantities } from "./quantity";
import type { InventoryMatch, Location } from "./server/items";
import type { DraftItem } from "./server/parse";
import type { LocationStrings } from "./strings";

const LOCATIONS: Location[] = ["fridge", "freezer", "pantry"];
const sectionIcons: Record<Location, string> = {
  fridge: "fridge",
  freezer: "fridge",
  pantry: "jar",
};

export type ReviewStrings = {
  uncertain: string;
  verify: string;
  include: string;
  manual: string;
  newItem: string;
  done: string;
  remove: string;
  empty: string;
  saveOne: string;
  saveFew: string;
  saveOther: string;
  saveFailed: string;
  name: string;
  quantity: string;
  quantityPlaceholder: string;
  location: string;
  expiry: string;
  expiryAdd: string;
};

/** Texts for items that are already at home (scan approval). */
export type MatchStrings = {
  newItems: string;
  have: string;
  haveDetail: string;
  choice: string;
  merge: string;
  separate: string;
  skip: string;
};

/** Add the found quantity to the item at home, keep it apart, or drop it. */
type Choice = "merge" | "separate" | "skip";

/** A found quantity to add to an item at home. */
export type Merge = { id: string; quantity: string };

type Row = DraftItem & {
  key: number;
  included: boolean;
  editing: boolean;
  match?: InventoryMatch;
  choice: Choice;
};

function toDraft(row: Row): DraftItem {
  return {
    name: row.name.trim(),
    quantity: row.quantity,
    location: row.location,
    expiresOn: row.expiresOn,
    expirySource: row.expirySource,
    category: row.category,
    shelfLifeDays: row.shelfLifeDays,
    uncertain: false,
  };
}

/**
 * Review proposed items before saving (Figma frame 04): tap a row to edit,
 * tick to include, then save them all at once.
 *
 * With `matches` (scan approval, Figma frame 26), items that are already at
 * home get their own section: add the found quantity to the item at home
 * (the default), keep it as a new item, or skip it.
 */
export function ReviewItems({
  initial,
  matches,
  today,
  lang,
  strings,
  matchStrings,
  locations,
  expiry,
  secondary,
  onSave,
}: {
  initial: DraftItem[];
  /** For each item in `initial`, the same food at home, or null. */
  matches?: (InventoryMatch | null)[];
  today: string;
  lang: string;
  strings: ReviewStrings;
  matchStrings?: MatchStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
  /** Replaces the "+ Ručně" button. */
  secondary?: { label: string; onClick: () => void };
  onSave: (items: DraftItem[], merges: Merge[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((item, key) => ({
      ...item,
      key,
      // Unsure items wait for a tick.
      included: !item.uncertain,
      editing: false,
      match: matches?.[key] ?? undefined,
      choice: "merge",
    })),
  );
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const fresh = rows.filter((r) => !r.match);
  const known = rows.filter((r) => r.match);
  const included = [
    ...fresh.filter((r) => r.included && r.name.trim()),
    ...known.filter((r) => r.choice === "separate"),
  ];
  const merges: Merge[] = known
    .filter((r) => r.choice === "merge")
    .map((r) => ({
      id: r.match!.id,
      quantity: addQuantities(r.match!.quantity, r.quantity),
    }));
  const count = included.length + merges.length;

  const update = (key: number, changes: Partial<Row>) =>
    setRows((all) =>
      all.map((r) => (r.key === key ? { ...r, ...changes } : r)),
    );

  const saveLabel = {
    one: strings.saveOne,
    few: strings.saveFew,
    other: strings.saveOther,
  }[pluralCategory(count, lang)].replace("{count}", String(count));

  return (
    <>
      <div className="flex flex-col gap-3">
        {rows.length === 0 && (
          <p className="text-body text-ink-muted">{strings.empty}</p>
        )}
        {LOCATIONS.map((location) => {
          const list = fresh.filter((r) => r.location === location);
          if (list.length === 0) return null;
          return (
            <section
              key={location}
              aria-label={locations[location]}
              className="flex flex-col gap-3"
            >
              <h2 className="text-caption text-ink-muted flex items-center gap-2 font-medium uppercase">
                <MaskIcon name={sectionIcons[location]} size={16} />
                {locations[location]}
              </h2>
              <ul className="flex flex-col">
                {list.map((row) =>
                  row.editing ? (
                    <EditRow
                      key={row.key}
                      row={row}
                      strings={strings}
                      locations={locations}
                      onChange={(changes) => update(row.key, changes)}
                      onRemove={() =>
                        setRows((all) => all.filter((r) => r.key !== row.key))
                      }
                    />
                  ) : (
                    <ViewRow
                      key={row.key}
                      row={row}
                      today={today}
                      lang={lang}
                      strings={strings}
                      expiry={expiry}
                      onEdit={() => update(row.key, { editing: true })}
                      onToggle={() =>
                        update(row.key, {
                          included: !row.included,
                          uncertain: false,
                        })
                      }
                    />
                  ),
                )}
              </ul>
            </section>
          );
        })}
        {known.length > 0 && matchStrings && (
          <section
            aria-label={matchStrings.have}
            className="flex flex-col gap-3"
          >
            <h2 className="text-caption text-ink-muted flex items-center gap-2 font-medium uppercase">
              <MaskIcon name="fridge" size={16} />
              {matchStrings.have} · {known.length}
            </h2>
            <ul className="flex flex-col gap-2.5">
              {known.map((row) => (
                <KnownRow
                  key={row.key}
                  row={row}
                  strings={matchStrings}
                  locations={locations}
                  onChoose={(choice) => update(row.key, { choice })}
                />
              ))}
            </ul>
          </section>
        )}
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.saveFailed}
          </p>
        )}
      </div>

      <footer className="border-line sticky bottom-0 -mx-5 mt-auto flex gap-2.5 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))]">
        {secondary ? (
          <Button
            variant="ghost"
            className="w-auto px-5"
            onClick={secondary.onClick}
          >
            {secondary.label}
          </Button>
        ) : (
          <Button
            variant="secondary"
            className="w-auto"
            onClick={() =>
              setRows((all) => [
                ...all,
                {
                  key: Math.max(-1, ...all.map((r) => r.key)) + 1,
                  name: "",
                  quantity: "",
                  location: "fridge",
                  expiresOn: null,
                  expirySource: null,
                  uncertain: false,
                  included: true,
                  editing: true,
                  choice: "merge",
                },
              ])
            }
          >
            {strings.manual}
          </Button>
        )}
        <Button
          disabled={pending || count === 0}
          onClick={() => {
            setFailed(false);
            startTransition(async () => {
              try {
                await onSave(included.map(toDraft), merges);
              } catch {
                setFailed(true);
              }
            });
          }}
        >
          {saveLabel}
        </Button>
      </footer>
    </>
  );
}

/** An item already at home: add to it, keep apart, or skip (frame 26). */
function KnownRow({
  row,
  strings,
  locations,
  onChoose,
}: {
  row: Row;
  strings: MatchStrings;
  locations: LocationStrings;
  onChoose: (choice: Choice) => void;
}) {
  const match = row.match!;
  const sum = addQuantities(match.quantity, row.quantity);
  const choices: { value: Choice; text: string }[] = [
    { value: "merge", text: strings.merge.replace("{quantity}", sum) },
    { value: "separate", text: strings.separate },
    { value: "skip", text: strings.skip },
  ];
  return (
    <li className="bg-cream border-turmeric flex flex-col gap-3 rounded-2xl border-[1.5px] p-3.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-body font-semibold">{match.name}</span>
        <span className="text-small text-ink-muted">
          {strings.haveDetail
            .replace(
              "{have}",
              [match.quantity, locations[match.location]]
                .filter(Boolean)
                .join(", "),
            )
            .replace("{found}", row.quantity || "?")}
        </span>
      </div>
      <div
        role="radiogroup"
        aria-label={strings.choice.replace("{name}", match.name)}
        className="flex flex-wrap gap-2"
      >
        {choices.map((choice) => (
          <ChipButton
            key={choice.value}
            role="radio"
            aria-checked={row.choice === choice.value}
            variant={row.choice === choice.value ? "selected" : "default"}
            onClick={() => onChoose(choice.value)}
          >
            {choice.text}
          </ChipButton>
        ))}
      </div>
    </li>
  );
}

function ViewRow({
  row,
  today,
  lang,
  strings,
  expiry,
  onEdit,
  onToggle,
}: {
  row: Row;
  today: string;
  lang: string;
  strings: ReviewStrings;
  expiry: ExpiryStrings;
  onEdit: () => void;
  onToggle: () => void;
}) {
  const label = expiryLabel(row.expiresOn, today, lang, expiry, "review");
  return (
    <li className="border-line flex items-center gap-3 border-b py-3">
      <button
        type="button"
        onClick={onEdit}
        className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
      >
        <span className="text-body font-semibold">{row.name}</span>
        <span className="text-small text-ink-muted">
          {row.uncertain ? strings.uncertain : row.quantity}
        </span>
      </button>
      {row.uncertain ? (
        <ChipButton variant="warning" onClick={onToggle}>
          {strings.verify}
        </ChipButton>
      ) : (
        <>
          {label && (
            <span className={chipClass(label.warning ? "warning" : "default")}>
              {label.text}
            </span>
          )}
          <button
            type="button"
            role="checkbox"
            aria-checked={row.included}
            aria-label={strings.include.replace("{name}", row.name)}
            onClick={onToggle}
            className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
              row.included
                ? "bg-basil text-white"
                : "border-line border-[1.5px]"
            }`}
          >
            {row.included && <MaskIcon name="check" size={14} />}
          </button>
        </>
      )}
    </li>
  );
}

function EditRow({
  row,
  strings,
  locations,
  onChange,
  onRemove,
}: {
  row: Row;
  strings: ReviewStrings;
  locations: LocationStrings;
  onChange: (changes: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const input = "text-body h-11 rounded-md border border-line px-3 font-normal";
  return (
    <li className="border-line flex flex-col gap-2.5 border-b py-3">
      <label className="text-small flex flex-col gap-1 font-semibold">
        {strings.name}
        <input
          autoFocus={!row.name}
          value={row.name}
          placeholder={strings.newItem}
          onChange={(e) => onChange({ name: e.target.value })}
          className={input}
        />
      </label>
      <label className="text-small flex flex-col gap-1 font-semibold">
        {strings.quantity}
        <input
          value={row.quantity}
          placeholder={strings.quantityPlaceholder}
          onChange={(e) => onChange({ quantity: e.target.value })}
          className={input}
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-small font-semibold">{strings.location}</span>
        <div className="flex gap-1.5">
          {LOCATIONS.map((location) => (
            <ChipButton
              key={location}
              variant={row.location === location ? "selected" : "default"}
              aria-pressed={row.location === location}
              onClick={() => onChange({ location })}
            >
              {locations[location]}
            </ChipButton>
          ))}
        </div>
      </div>
      <label className="text-small flex flex-col gap-1 font-semibold">
        {strings.expiry}
        <input
          type="date"
          value={row.expiresOn ?? ""}
          onChange={(e) =>
            onChange({
              expiresOn: e.target.value || null,
              expirySource: e.target.value ? "user" : null,
            })
          }
          className={input}
        />
      </label>
      <div className="flex gap-2">
        <Button
          variant="ghost"
          className="text-tomato flex-1"
          onClick={onRemove}
        >
          <Image src="/icons/trash.svg" alt="" width={18} height={18} />
          <span className="ml-2">{strings.remove}</span>
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          disabled={!row.name.trim()}
          onClick={() =>
            onChange({ editing: false, uncertain: false, included: true })
          }
        >
          {strings.done}
        </Button>
      </div>
    </li>
  );
}
