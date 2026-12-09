"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ChipButton, chipClass } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { finishItemAction, updateItemAction, usedSomeAction } from "./actions";
import { expiryLabel, type ExpiryStrings } from "./expiry";
import { ItemIcon } from "./item-icon";
import { stepQuantity } from "./quantity";
import type { InventoryRow, Location } from "./server/items";
import type { ItemSheetStrings, LocationStrings } from "./strings";

const LOCATIONS: Location[] = ["fridge", "freezer", "pantry"];

function shortDate(date: string, lang: string) {
  return new Intl.DateTimeFormat(lang, {
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/**
 * The item detail as a side panel next to the list on tablets and desktops
 * (Figma Tablet/Desktop frame 06).
 */
export function ItemPanel({
  item,
  onClose,
  closeLabel,
  ...rest
}: {
  item: InventoryRow;
  onClose: () => void;
  closeLabel: string;
  today: string;
  lang: string;
  strings: ItemSheetStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
}) {
  return (
    <aside
      aria-label={item.name}
      className="border-line relative flex w-[320px] shrink-0 flex-col self-start rounded-[20px] border bg-white p-5 pt-14 xl:w-[380px]"
    >
      <button
        type="button"
        aria-label={closeLabel}
        onClick={onClose}
        className="bg-cream absolute top-4 right-4 flex rounded-full p-2"
      >
        <MaskIcon name="x" size={16} />
      </button>
      <SheetBody key={item.id} item={item} onClose={onClose} {...rest} />
    </aside>
  );
}

/** Quick actions and edits for one inventory item (Figma frame 06). */
export function ItemSheet({
  item,
  onClose,
  today,
  lang,
  strings,
  locations,
  expiry,
}: {
  item: InventoryRow | null;
  onClose: () => void;
  today: string;
  lang: string;
  strings: ItemSheetStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
}) {
  return (
    <BottomSheet
      open={item !== null}
      onClose={onClose}
      label={item?.name ?? ""}
    >
      {item && (
        <SheetBody
          key={item.id}
          item={item}
          onClose={onClose}
          today={today}
          lang={lang}
          strings={strings}
          locations={locations}
          expiry={expiry}
        />
      )}
    </BottomSheet>
  );
}

function SheetBody({
  item,
  onClose,
  today,
  lang,
  strings,
  locations,
  expiry,
}: {
  item: InventoryRow;
  onClose: () => void;
  today: string;
  lang: string;
  strings: ItemSheetStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"view" | "rename" | "used_some">("view");
  const [draft, setDraft] = useState("");
  const [quantity, setQuantity] = useState(item.quantity);
  const label = expiryLabel(item.expiresOn, today, lang, expiry);

  function run(action: () => Promise<void>, close = false) {
    setFailed(false);
    startTransition(async () => {
      try {
        await action();
        if (close) onClose();
        else setMode("view");
      } catch {
        setFailed(true);
      }
    });
  }

  function saveQuantity(next: string) {
    setQuantity(next);
    if (next.trim() !== item.quantity) {
      run(() => updateItemAction(item.id, { quantity: next }));
    }
  }

  const subtitle = strings.addedOn
    .replace("{location}", locations[item.location])
    .replace("{date}", shortDate(item.addedOn, lang));

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex items-center gap-3">
        <ItemIcon
          location={item.location}
          warning={!!label?.warning}
          size="lg"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {mode === "rename" ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                run(() => updateItemAction(item.id, { name: draft }));
              }}
            >
              <input
                aria-label={strings.name}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="text-body border-line h-10 min-w-0 flex-1 rounded-md border px-3"
              />
              <button
                type="submit"
                disabled={pending || !draft.trim()}
                className="text-small text-basil font-semibold"
              >
                {strings.save}
              </button>
            </form>
          ) : (
            <h2 className="font-display text-h1 font-bold">{item.name}</h2>
          )}
          <p className="text-small text-ink-muted">{subtitle}</p>
        </div>
        {mode !== "rename" && (
          <button
            type="button"
            aria-label={strings.rename}
            onClick={() => {
              setDraft(item.name);
              setMode("rename");
            }}
            className="flex"
          >
            <Image src="/icons/edit.svg" alt="" width={20} height={20} />
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <QuickAction
          icon="minus"
          label={strings.usedSome}
          className="bg-cream text-ink"
          disabled={pending}
          onClick={() => {
            setDraft(item.quantity);
            setMode("used_some");
          }}
        />
        <QuickAction
          icon="check"
          label={strings.usedUp}
          className="bg-basil-soft text-basil"
          disabled={pending}
          onClick={() => run(() => finishItemAction(item.id, "used_up"), true)}
        />
        <QuickAction
          icon="trash"
          label={strings.thrownAway}
          className="bg-tomato-soft text-tomato"
          disabled={pending}
          onClick={() =>
            run(() => finishItemAction(item.id, "thrown_away"), true)
          }
        />
      </div>

      {mode === "used_some" && (
        <form
          className="bg-cream flex flex-col gap-2 rounded-2xl p-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              await usedSomeAction(item.id, draft);
              setQuantity(draft);
            });
          }}
        >
          <label className="text-small flex flex-col gap-1 font-semibold">
            {strings.leftPrompt}
            <input
              autoFocus
              value={draft}
              placeholder={strings.quantityPlaceholder}
              onChange={(e) => setDraft(e.target.value)}
              className="text-body border-line h-11 rounded-md border bg-white px-3 font-normal"
            />
          </label>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={() => setMode("view")}
            >
              {strings.cancel}
            </Button>
            <Button type="submit" className="flex-1" disabled={pending}>
              {strings.save}
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-col">
        <div className="border-line flex items-center gap-3 border-b py-3">
          <span className="text-small flex-1" id="qty-label">
            {strings.quantity}
          </span>
          <div
            role="group"
            aria-labelledby="qty-label"
            className="border-line flex items-center gap-2 rounded-full border px-1.5 py-1"
          >
            <StepButton
              icon="minus"
              label={strings.less}
              disabled={pending || stepQuantity(quantity, -1) === null}
              onClick={() => saveQuantity(stepQuantity(quantity, -1)!)}
            />
            <input
              aria-labelledby="qty-label"
              value={quantity}
              placeholder={strings.quantityPlaceholder}
              onChange={(e) => setQuantity(e.target.value)}
              onBlur={(e) => saveQuantity(e.target.value)}
              size={Math.max(4, quantity.length)}
              className="text-small bg-transparent text-center font-semibold outline-none"
            />
            <StepButton
              icon="plus"
              label={strings.more}
              disabled={pending || stepQuantity(quantity, 1) === null}
              onClick={() => saveQuantity(stepQuantity(quantity, 1)!)}
            />
          </div>
        </div>

        <div className="border-line flex items-center gap-3 border-b py-3">
          <span className="text-small flex-1" id="loc-label">
            {strings.location}
          </span>
          <div
            role="group"
            aria-labelledby="loc-label"
            className="flex gap-1.5"
          >
            {LOCATIONS.map((location) => (
              <ChipButton
                key={location}
                variant={location === item.location ? "selected" : "default"}
                aria-pressed={location === item.location}
                disabled={pending}
                onClick={() =>
                  location !== item.location &&
                  run(() => updateItemAction(item.id, { location }))
                }
              >
                {locations[location]}
              </ChipButton>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 py-3">
          <div className="text-small flex flex-1 flex-col gap-0.5">
            <span id="exp-label">{strings.expiry}</span>
            <span className="text-ink-muted">
              {item.expiresOn === null
                ? strings.expiryNone
                : item.expirySource === "ai"
                  ? strings.expiryAi
                  : strings.expiryUser}
            </span>
          </div>
          <label
            className={`relative ${chipClass(label?.warning ? "warning" : "default")}`}
          >
            {label
              ? item.expiresOn &&
                (label.text.includes(".")
                  ? label.text
                  : `${label.text} ${shortDate(item.expiresOn, lang)}`)
              : strings.expiryAdd}
            <input
              type="date"
              aria-labelledby="exp-label"
              value={item.expiresOn ?? ""}
              disabled={pending}
              onChange={(e) =>
                run(() =>
                  updateItemAction(item.id, {
                    expiresOn: e.target.value || null,
                  }),
                )
              }
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      {failed && (
        <p role="alert" className="text-small text-tomato">
          {strings.failed}
        </p>
      )}
    </div>
  );
}

function QuickAction({
  icon,
  label,
  className,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  className: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`text-small flex min-w-0 flex-1 flex-col items-center gap-2 rounded-2xl p-3 font-semibold disabled:opacity-60 ${className}`}
    >
      <MaskIcon name={icon} size={22} />
      {label}
    </button>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex disabled:opacity-30"
    >
      <Image src={`/icons/${icon}.svg`} alt="" width={16} height={16} />
    </button>
  );
}
