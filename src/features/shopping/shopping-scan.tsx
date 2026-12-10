"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ChipButton } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { CameraScreen, uploadPhoto } from "@/features/inventory/camera";
import type { Location } from "@/features/inventory/server/items";
import { pluralCategory } from "@/lib/i18n/format";
import {
  confirmPurchaseAction,
  discardScanAction,
  scanPurchaseAction,
} from "./actions";
import { CheckCircle } from "./check-circle";
import type { ShoppingRow } from "./server/list";
import type { ScanItem, ScanMatch } from "./server/scan";
import type { ScanStrings } from "./strings";

type Status =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "working" }
  | {
      kind: "error";
      reason: "failed" | "too_large" | "budget_exceeded" | "nothing";
    };

type Review = {
  shop: string | null;
  matched: ScanMatch[];
  added: ScanItem[];
};

const NEXT_LOCATION: Record<Location, Location> = {
  fridge: "freezer",
  freezer: "pantry",
  pantry: "fridge",
};

/**
 * After shopping: photograph the receipt or the groceries, then confirm
 * what the AI matched to the list (Figma frame 11).
 */
export function ShoppingScan({
  list,
  lang,
  strings,
}: {
  list: ShoppingRow[];
  lang: string;
  strings: ScanStrings;
}) {
  const router = useRouter();
  const [uploadIds, setUploadIds] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [review, setReview] = useState<Review | null>(null);

  async function takePhotos(photos: Promise<Blob>[]) {
    setStatus({ kind: "uploading" });
    try {
      for (const pending of photos) {
        const id = await uploadPhoto(await pending, "receipt");
        setUploadIds((ids) => [...ids, id]);
      }
      setStatus({ kind: "idle" });
    } catch (error) {
      setStatus({
        kind: "error",
        reason:
          error instanceof Error && error.message === "too_large"
            ? "too_large"
            : "failed",
      });
    }
  }

  async function scan() {
    setStatus({ kind: "working" });
    try {
      const result = await scanPurchaseAction(uploadIds);
      if (result.mode !== "ai") {
        setStatus({
          kind: "error",
          reason:
            result.reason === "budget_exceeded" ? "budget_exceeded" : "failed",
        });
        return;
      }
      if (result.matched.length + result.added.length === 0) {
        setStatus({ kind: "error", reason: "nothing" });
        return;
      }
      setStatus({ kind: "idle" });
      setReview(result);
    } catch {
      setStatus({ kind: "error", reason: "failed" });
    }
  }

  if (review) {
    return (
      <ScanReview
        review={review}
        list={list}
        lang={lang}
        strings={strings}
        onBack={() => setReview(null)}
        onConfirm={async (input) => {
          await confirmPurchaseAction(input, uploadIds);
          router.push("/shopping");
        }}
      />
    );
  }

  const count = uploadIds.length;
  const busy = status.kind === "uploading" || status.kind === "working";
  const message = (camera: string) => {
    switch (status.kind) {
      case "uploading":
        return strings.uploading;
      case "working":
        return strings.working;
      case "error":
        return {
          failed: strings.failed,
          too_large: strings.tooLarge,
          budget_exceeded: strings.budgetExceeded,
          nothing: strings.nothing,
        }[status.reason];
    }
    if (count > 0) {
      return strings.taken[pluralCategory(count, lang)].replace(
        "{count}",
        String(count),
      );
    }
    return camera === "off" ? strings.noCamera : strings.aim;
  };

  return (
    <CameraScreen
      title={strings.title}
      closeLabel={strings.close}
      onClose={() => {
        if (uploadIds.length > 0) void discardScanAction(uploadIds);
        router.push("/shopping");
      }}
      active
      message={message}
      galleryLabel={strings.gallery}
      drop={strings.drop}
      lens={strings.lens}
      shutterLabel={strings.shutter}
      busy={busy}
      onPhotos={(photos) => void takePhotos(photos)}
      doneLabel={strings.done}
      doneCount={count}
      onDone={() => void scan()}
    />
  );
}

type PurchaseInput = Parameters<typeof confirmPurchaseAction>[0];

function inventoryFields(item: ScanItem) {
  return {
    quantity: item.quantity,
    location: item.location,
    expiresOn: item.expiresOn,
    expirySource: item.expiresOn ? ("ai" as const) : null,
    category: item.category,
    shelfLifeDays:
      item.shelfLifeDays == null ? null : Math.max(0, item.shelfLifeDays),
  };
}

function ScanReview({
  review,
  list,
  lang,
  strings,
  onBack,
  onConfirm,
}: {
  review: Review;
  list: ShoppingRow[];
  lang: string;
  strings: ScanStrings;
  onBack: () => void;
  onConfirm: (input: PurchaseInput) => Promise<void>;
}) {
  const matchedIds = new Set(review.matched.map((m) => m.listItemId));
  const remaining = list.filter((r) => !matchedIds.has(r.id));
  const [matched, setMatched] = useState(() => review.matched.map(() => true));
  const [added, setAdded] = useState(() =>
    review.added.map((item) => ({ include: true, location: item.location })),
  );
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const [date] = useState(() =>
    new Intl.DateTimeFormat(lang, {
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date()),
  );
  const eyebrow = review.shop
    ? strings.eyebrowShop.replace("{shop}", review.shop).replace("{date}", date)
    : strings.eyebrow.replace("{date}", date);
  const hint = strings.hint
    .replace("{matched}", String(review.matched.length))
    .replace("{added}", String(review.added.length));

  function confirm() {
    setFailed(false);
    startTransition(async () => {
      try {
        await onConfirm({
          bought: review.matched
            .filter((_, i) => matched[i])
            .map((m) => ({ listItemId: m.listItemId, ...inventoryFields(m) })),
          added: review.added
            .map((item, i) => ({ item, state: added[i]! }))
            .filter(({ state }) => state.include)
            .map(({ item, state }) => ({
              name: item.name,
              ...inventoryFields(item),
              location: state.location,
            })),
          tickedOnly: [...ticked],
        });
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <PageHeader
        title={strings.reviewTitle}
        eyebrow={eyebrow}
        backLabel={strings.back}
        onBack={onBack}
      />
      <div className="flex flex-1 flex-col gap-3 px-5 pt-2 pb-4 md:max-w-[808px] md:px-7 xl:max-w-[840px] xl:px-10">
        <p className="text-small bg-basil-soft text-basil flex items-center gap-2.5 rounded-2xl p-3">
          <MaskIcon name="sparkle" size={20} />
          <span className="flex-1">{hint}</span>
        </p>

        {review.matched.length > 0 && (
          <Section title={strings.matched}>
            {review.matched.map((item, i) => (
              <Row
                key={item.listItemId}
                name={item.name}
                detail={strings.onReceipt.replace("{text}", item.receiptText)}
                checked={matched[i]!}
                label={`${strings.tick}: ${item.name}`}
                onChange={(value) =>
                  setMatched((m) => m.map((v, j) => (j === i ? value : v)))
                }
              />
            ))}
          </Section>
        )}

        {review.added.length > 0 && (
          <Section title={strings.added}>
            {review.added.map((item, i) => {
              const state = added[i]!;
              const update = (next: Partial<typeof state>) =>
                setAdded((all) =>
                  all.map((s, j) => (j === i ? { ...s, ...next } : s)),
                );
              const where = strings.locations[state.location];
              return (
                <Row
                  key={`${item.name}-${i}`}
                  name={item.name}
                  detail={item.receiptText}
                  checked={state.include}
                  label={`${strings.tick}: ${item.name}`}
                  onChange={(include) => update({ include })}
                  extra={
                    <ChipButton
                      aria-label={strings.location.replace("{location}", where)}
                      onClick={() =>
                        update({ location: NEXT_LOCATION[state.location] })
                      }
                    >
                      {where}
                    </ChipButton>
                  }
                />
              );
            })}
          </Section>
        )}

        {remaining.length > 0 && (
          <Section title={strings.remaining}>
            {remaining.map((row) => (
              <Row
                key={row.id}
                name={row.name}
                detail={strings.notFound}
                plain
                checked={ticked.has(row.id)}
                label={`${strings.tick}: ${row.name}`}
                onChange={(value) =>
                  setTicked((current) => {
                    const next = new Set(current);
                    if (value) next.add(row.id);
                    else next.delete(row.id);
                    return next;
                  })
                }
              />
            ))}
          </Section>
        )}

        <p className="text-caption text-ink-muted font-medium">
          {strings.retention}
        </p>
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.saveFailed}
          </p>
        )}
      </div>
      <footer className="border-line sticky bottom-0 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))] md:flex md:justify-end md:px-7 md:pb-6 xl:px-10">
        <Button className="md:w-auto" disabled={pending} onClick={confirm}>
          {strings.confirm}
        </Button>
      </footer>
    </main>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="text-caption text-ink-muted font-medium uppercase">
        {title}
      </h2>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

function Row({
  name,
  detail,
  checked,
  label,
  onChange,
  extra,
  plain = false,
}: {
  name: string;
  detail: string;
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
  extra?: React.ReactNode;
  /** Regular weight, for items that are not on the receipt. */
  plain?: boolean;
}) {
  return (
    <li className="border-line flex items-center gap-3 border-b py-3 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`text-body ${plain ? "" : "font-semibold"}`}>
          {name}
        </span>
        {detail && <span className="text-small text-ink-muted">{detail}</span>}
      </div>
      {extra}
      <CheckCircle checked={checked} label={label} onChange={onChange} />
    </li>
  );
}
