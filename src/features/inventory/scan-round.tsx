"use client";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { chipClass } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { pluralCategory } from "@/lib/i18n/format";
import { expiryLabel, type ExpiryStrings } from "./expiry";
import { type Merge, ReviewItems } from "./review-items";
import type { InventoryMatch } from "./server/items";
import type { DraftItem } from "./server/parse";
import type { LocationStrings, PhotoStrings } from "./strings";

type ScanStrings = PhotoStrings["scan"];
type Plural = { one: string; few: string; other: string };

/** "{count} fotky" with the right plural form. */
export function plural(forms: Plural, count: number, lang: string) {
  return forms[pluralCategory(count, lang)].replace("{count}", String(count));
}

/** One photo of the round: its upload id and a local preview. */
export type RoundPhoto = { id: string; url: string };

export type RoundStatus =
  { kind: "working" } | { kind: "ready" } | { kind: "error"; message: string };

const page =
  "flex flex-1 flex-col gap-3 px-5 pt-2 md:max-w-[808px] md:px-7 xl:max-w-[840px] xl:px-10";

/** Progress of one round: photos, recognition, approval (Figma 23–26). */
export function ScanSteps({
  step,
  strings,
}: {
  step: 1 | 2 | 3;
  strings: ScanStrings;
}) {
  return (
    <ol aria-label={strings.steps} className="grid grid-cols-3 gap-2">
      {strings.stepNames.map((name, index) => {
        const n = index + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li
            key={name}
            aria-current={state === "current" ? "step" : undefined}
            className="flex flex-col gap-1.5"
          >
            <span
              className={`h-1 rounded-full ${
                state === "done"
                  ? "bg-basil"
                  : state === "current"
                    ? "bg-turmeric"
                    : "bg-line"
              }`}
            />
            <span
              className={`text-caption ${
                state === "current"
                  ? "text-ink font-semibold"
                  : state === "done"
                    ? "text-basil font-medium"
                    : "text-ink-muted font-medium"
              }`}
            >
              {n} · {name}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function PhotoStrip({
  photos,
  working,
  canAdd,
  onAdd,
  strings,
}: {
  photos: RoundPhoto[];
  working: boolean;
  canAdd: boolean;
  onAdd: () => void;
  strings: ScanStrings;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {photos.map((photo, index) => (
        <li
          key={photo.id}
          className="bg-line border-line relative size-16 overflow-hidden rounded-xl border"
        >
          {/* Local blob previews: next/image cannot optimize them. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.url}
            alt={strings.photoAlt.replace("{count}", String(index + 1))}
            className="size-full object-cover"
          />
          {working && index === photos.length - 1 && (
            <span className="bg-turmeric absolute inset-x-0 top-1/3 h-[3px] animate-pulse shadow-[0_0_8px_var(--color-turmeric)]" />
          )}
        </li>
      ))}
      {canAdd && (
        <li>
          <button
            type="button"
            aria-label={strings.addPhotoLabel}
            onClick={onAdd}
            className="bg-cream border-basil text-basil text-caption flex size-16 flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] border-dashed font-medium"
          >
            <MaskIcon name="plus" size={20} />
            {strings.addPhoto}
          </button>
        </li>
      )}
    </ul>
  );
}

/**
 * Step 2 of a round (Figma 23 and 24): the round's photos, what the AI
 * found on them so far, and a way to add another photo before approving.
 */
export function RoundView({
  round,
  photos,
  items,
  status,
  maxPhotos,
  today,
  lang,
  strings,
  expiry,
  onAddPhoto,
  onContinue,
  onDiscard,
  continuing,
}: {
  round: number;
  photos: RoundPhoto[];
  items: DraftItem[];
  status: RoundStatus;
  maxPhotos: number;
  today: string;
  lang: string;
  strings: PhotoStrings;
  expiry: ExpiryStrings;
  onAddPhoto: () => void;
  onContinue: () => void;
  onDiscard: () => void;
  continuing: boolean;
}) {
  const s = strings.scan;
  const working = status.kind === "working";
  const eyebrow = [
    s.round.replace("{round}", String(round)),
    plural(s.photos, photos.length, lang),
    ...(status.kind === "ready" ? [plural(s.found, items.length, lang)] : []),
  ].join(" · ");
  const unsure = items.some((item) => item.uncertain);
  const canAdd = photos.length < maxPhotos;

  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <PageHeader
        title={working ? strings.working : s.title}
        eyebrow={eyebrow}
        backLabel={s.back}
        onBack={onAddPhoto}
      />
      <div className={page}>
        <ScanSteps step={2} strings={s} />
        <PhotoStrip
          photos={photos}
          working={working}
          canAdd={canAdd}
          onAdd={onAddPhoto}
          strings={s}
        />
        {status.kind === "error" ? (
          <p
            role="alert"
            className="text-small bg-tomato-soft text-tomato rounded-2xl p-3"
          >
            {status.message}
          </p>
        ) : (
          <p
            role="status"
            className="text-small bg-basil-soft text-basil flex items-center gap-2.5 rounded-2xl p-3"
          >
            <MaskIcon name="sparkle" size={20} />
            <span className="flex-1">
              {working ? s.hintWorking : unsure ? s.hintUnsure : s.hintReady}
            </span>
          </p>
        )}

        {working ? (
          <ul aria-hidden className="flex flex-col">
            {[150, 120, 170, 110].map((width) => (
              <li
                key={width}
                className="border-line flex animate-pulse items-center justify-between border-b py-4"
              >
                <span className="flex flex-col gap-2">
                  <span
                    className="bg-line h-3.5 rounded-md"
                    style={{ width }}
                  />
                  <span
                    className="bg-line h-2.5 rounded-md"
                    style={{ width: width / 2 }}
                  />
                </span>
                <span className="bg-line h-8 w-20 rounded-full" />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-col">
            {items.map((item, index) => {
              const label = item.uncertain
                ? { text: s.unsure, warning: true }
                : expiryLabel(item.expiresOn, today, lang, expiry, "review");
              return (
                <li
                  key={`${item.name}-${index}`}
                  className="border-line flex items-center gap-3 border-b py-3"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body font-semibold">{item.name}</span>
                    <span className="text-small text-ink-muted">
                      {item.uncertain
                        ? [item.quantity, s.unsureHint]
                            .filter(Boolean)
                            .join(" · ")
                        : item.quantity}
                    </span>
                  </span>
                  {label && (
                    <span
                      className={chipClass(
                        label.warning ? "warning" : "default",
                      )}
                    >
                      {label.text}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <footer className="border-line sticky bottom-0 -mx-5 mt-auto flex gap-2.5 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))]">
          {canAdd && (
            <Button
              variant="secondary"
              className="w-auto shrink-0 whitespace-nowrap"
              onClick={onAddPhoto}
            >
              {s.addPhotoButton}
            </Button>
          )}
          {!working && items.length === 0 ? (
            <Button variant="ghost" onClick={onDiscard}>
              {s.discard}
            </Button>
          ) : (
            <Button disabled={working || continuing} onClick={onContinue}>
              {working ? strings.working : s.continue}
            </Button>
          )}
        </footer>
      </div>
    </main>
  );
}

/**
 * Step 3 of a round (Figma 26): edit and approve the found items. Items
 * already at home are offered as "add to what you have" instead of twice.
 */
export function ApproveView({
  round,
  photos,
  items,
  matches,
  today,
  lang,
  strings,
  locations,
  expiry,
  onBack,
  onDiscard,
  onSave,
}: {
  round: number;
  photos: number;
  items: DraftItem[];
  matches: (InventoryMatch | null)[] | undefined;
  today: string;
  lang: string;
  strings: PhotoStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
  onBack: () => void;
  onDiscard: () => void;
  onSave: (items: DraftItem[], merges: Merge[]) => Promise<void>;
}) {
  const s = strings.scan;
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <PageHeader
        title={s.approveTitle}
        eyebrow={[
          s.round.replace("{round}", String(round)),
          plural(s.photos, photos, lang),
        ].join(" · ")}
        backLabel={strings.back}
        onBack={onBack}
      />
      <div className={page}>
        <ScanSteps step={3} strings={s} />
        <ReviewItems
          initial={items}
          matches={matches}
          today={today}
          lang={lang}
          strings={strings.review}
          matchStrings={strings.matches}
          locations={locations}
          expiry={expiry}
          secondary={{ label: s.discard, onClick: onDiscard }}
          onSave={onSave}
        />
      </div>
    </main>
  );
}
