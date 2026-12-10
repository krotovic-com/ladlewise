"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CheckCircle } from "@/features/shopping/check-circle";
import { pluralCategory } from "@/lib/i18n/format";
import {
  applyReconcileAction,
  discardPhotosAction,
  reconcileAction,
} from "./actions";
import { CameraScreen, uploadPhoto } from "./camera";
import type { Location } from "./server/items";
import type { ReconcileResult } from "./server/reconcile";
import type { CheckStrings, LocationStrings } from "./strings";

const PLACES: Location[] = ["fridge", "freezer", "pantry"];

type Status =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "working" }
  | { kind: "error"; reason: "failed" | "too_large" | "budget_exceeded" };

function Row({
  checked,
  onChange,
  label,
  title,
  detail,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  title: string;
  detail: string;
}) {
  return (
    <li className="border-line flex items-center gap-3 border-b py-3">
      <CheckCircle checked={checked} onChange={onChange} label={label} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold">{title}</span>
        {detail && <span className="text-small text-ink-muted">{detail}</span>}
      </span>
    </li>
  );
}

/** The proposed changes, each one on by default and easy to switch off. */
function Review({
  result,
  uploadIds,
  strings,
  locations,
}: {
  result: ReconcileResult;
  uploadIds: string[];
  strings: CheckStrings;
  locations: LocationStrings;
}) {
  const router = useRouter();
  const [off, setOff] = useState<Set<string>>(new Set());
  const [saving, start] = useTransition();
  const on = (key: string) => !off.has(key);
  const flip = (key: string) => (checked: boolean) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggle = (name: string) => strings.toggle.replace("{name}", name);

  const usedUp = result.gone.filter((g) => on(`gone:${g.id}`));
  const quantities = result.changed.filter((c) => on(`changed:${c.id}`));
  const added = result.added.filter((_, i) => on(`added:${i}`));
  const count = usedUp.length + quantities.length + added.length;
  const empty =
    result.gone.length + result.changed.length + result.added.length === 0;

  function done() {
    router.push("/inventory");
  }

  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <PageHeader
        title={strings.reviewTitle}
        backHref="/inventory"
        backLabel={strings.backToInventory}
      />
      <div className="flex flex-1 flex-col gap-4 px-5 pt-1 pb-4 md:max-w-[808px] md:px-7 xl:max-w-[840px] xl:px-10">
        {empty ? (
          <p className="text-body">{strings.nothing}</p>
        ) : (
          <p className="text-small text-ink-muted">{strings.reviewHint}</p>
        )}
        {result.gone.length > 0 && (
          <section>
            <h2 className="text-caption text-ink-muted font-medium uppercase">
              {strings.gone}
            </h2>
            <ul>
              {result.gone.map((g) => (
                <Row
                  key={g.id}
                  checked={on(`gone:${g.id}`)}
                  onChange={flip(`gone:${g.id}`)}
                  label={toggle(g.name)}
                  title={g.name}
                  detail={strings.goneDetail}
                />
              ))}
            </ul>
          </section>
        )}
        {result.changed.length > 0 && (
          <section>
            <h2 className="text-caption text-ink-muted font-medium uppercase">
              {strings.changed}
            </h2>
            <ul>
              {result.changed.map((c) => (
                <Row
                  key={c.id}
                  checked={on(`changed:${c.id}`)}
                  onChange={flip(`changed:${c.id}`)}
                  label={toggle(c.name)}
                  title={c.name}
                  detail={c.from ? `${c.from} → ${c.to}` : c.to}
                />
              ))}
            </ul>
          </section>
        )}
        {result.added.length > 0 && (
          <section>
            <h2 className="text-caption text-ink-muted font-medium uppercase">
              {strings.added}
            </h2>
            <ul>
              {result.added.map((item, i) => (
                <Row
                  key={`${item.name}-${i}`}
                  checked={on(`added:${i}`)}
                  onChange={flip(`added:${i}`)}
                  label={toggle(item.name)}
                  title={item.name}
                  detail={[item.quantity, locations[item.location]]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
      <footer className="border-line sticky bottom-0 border-t bg-white px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)] md:px-7 xl:px-10">
        {empty ? (
          <Button
            onClick={() => {
              void discardPhotosAction(uploadIds);
              done();
            }}
          >
            {strings.backToInventory}
          </Button>
        ) : (
          <Button
            disabled={saving || count === 0}
            onClick={() =>
              start(async () => {
                await applyReconcileAction(
                  {
                    usedUp: usedUp.map((g) => g.id),
                    quantities: quantities.map((c) => ({
                      id: c.id,
                      quantity: c.to,
                    })),
                    added,
                  },
                  uploadIds,
                );
                done();
              })
            }
          >
            {strings.save.replace("{count}", String(count))}
          </Button>
        )}
      </footer>
    </main>
  );
}

/**
 * Photo check: photos of one place are compared with the inventory, and
 * the person confirms what changed (used up, less left, new things).
 */
export function PhotoCheck({
  lang,
  strings,
  locations,
}: {
  lang: string;
  strings: CheckStrings;
  locations: LocationStrings;
}) {
  const router = useRouter();
  const [place, setPlace] = useState<Location>("fridge");
  const [uploadIds, setUploadIds] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [result, setResult] = useState<ReconcileResult | null>(null);

  async function upload(blobs: Promise<Blob>[]) {
    setStatus({ kind: "uploading" });
    try {
      for (const pending of blobs) {
        const id = await uploadPhoto(await pending, "fridge");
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

  async function compare() {
    setStatus({ kind: "working" });
    try {
      const found = await reconcileAction(uploadIds, place);
      if (found.mode !== "ai") {
        setStatus({
          kind: "error",
          reason:
            found.reason === "budget_exceeded" ? "budget_exceeded" : "failed",
        });
        return;
      }
      setResult(found);
      setStatus({ kind: "idle" });
    } catch {
      setStatus({ kind: "error", reason: "failed" });
    }
  }

  if (result) {
    return (
      <Review
        result={result}
        uploadIds={uploadIds}
        strings={strings}
        locations={locations}
      />
    );
  }

  const count = uploadIds.length;
  const message = (camera: string) => {
    if (status.kind === "uploading") return strings.uploading;
    if (status.kind === "working") return strings.working;
    if (status.kind === "error") {
      return {
        failed: strings.failed,
        too_large: strings.tooLarge,
        budget_exceeded: strings.budgetExceeded,
      }[status.reason];
    }
    if (count > 0) {
      return {
        one: strings.takenOne,
        few: strings.takenFew,
        other: strings.takenOther,
      }[pluralCategory(count, lang)].replace("{count}", String(count));
    }
    return camera === "off" ? strings.noCamera : strings.aim;
  };

  return (
    <CameraScreen
      title={strings.title}
      closeLabel={strings.close}
      onClose={() => {
        if (uploadIds.length > 0) void discardPhotosAction(uploadIds);
        router.push("/inventory");
      }}
      topControl={
        <div
          role="radiogroup"
          aria-label={strings.placeLabel}
          className="text-small flex flex-1 rounded-full bg-white/18 p-1 font-semibold text-white"
        >
          {PLACES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={place === p}
              onClick={() => setPlace(p)}
              className={`flex-1 rounded-full px-3 py-2 ${
                place === p ? "text-ink bg-white" : "text-white"
              }`}
            >
              {locations[p]}
            </button>
          ))}
        </div>
      }
      active
      message={message}
      galleryLabel={strings.gallery}
      drop={strings.drop}
      lens={strings.lens}
      shutterLabel={strings.shutter}
      busy={status.kind === "uploading" || status.kind === "working"}
      onPhotos={(photos) => void upload(photos)}
      doneLabel={strings.done}
      doneCount={count}
      onDone={() => void compare()}
    />
  );
}
