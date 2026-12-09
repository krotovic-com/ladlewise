"use client";

import { useRef, useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { IconBox } from "@/features/settings/icon-box";
import { uploadPhoto } from "@/features/inventory/camera";
import { prepareFile } from "@/features/inventory/photo-image";
import {
  identifyEquipmentAction,
  removeEquipmentAction,
  updateEquipmentAction,
} from "./actions";
import type { EquipmentStrings } from "./strings";
import {
  APPLIANCE_TYPES,
  type ApplianceType,
  type EquipmentView as Item,
} from "./types";

const ICONS: Record<ApplianceType, string> = {
  oven: "oven",
  hob: "flame",
  microwave: "oven",
  air_fryer: "sun",
  steam_oven: "oven",
  multicooker: "jar",
  slow_cooker: "jar",
  blender: "utensils",
  food_processor: "utensils",
  stand_mixer: "utensils",
  grill: "flame",
  other: "utensils",
};

type ErrorKey = keyof EquipmentStrings["errors"];

function name(item: Item, strings: EquipmentStrings) {
  return item.applianceType === "other" && item.label
    ? item.label
    : strings.types[item.applianceType];
}

function EditSheet({
  item,
  strings,
  onClose,
}: {
  item: Item;
  strings: EquipmentStrings;
  onClose: () => void;
}) {
  const [type, setType] = useState<ApplianceType>(item.applianceType);
  const [pending, start] = useTransition();
  const field = "border-line text-body rounded-xl border px-3 py-2.5";
  const label = "flex flex-col gap-1";
  const caption = "text-small text-ink-muted";

  return (
    <BottomSheet open onClose={onClose} label={strings.editTitle}>
      <form
        className="flex flex-col gap-3 px-5 pt-2 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const text = (key: string) => String(data.get(key) ?? "");
          const temp = Number.parseInt(text("maxTempC"), 10);
          start(async () => {
            await updateEquipmentAction(item.id, {
              applianceType: type,
              label: text("label"),
              brand: text("brand"),
              model: text("model"),
              features: text("features").split(","),
              maxTempC: Number.isFinite(temp) ? temp : null,
              notes: text("notes"),
            });
            onClose();
          });
        }}
      >
        <h2 className="font-display text-h2">{strings.editTitle}</h2>
        <label className={label}>
          <span className={caption}>{strings.type}</span>
          <select
            name="applianceType"
            value={type}
            onChange={(e) => setType(e.target.value as ApplianceType)}
            className={`${field} bg-white`}
          >
            {APPLIANCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {strings.types[t]}
              </option>
            ))}
          </select>
        </label>
        {type === "other" && (
          <label className={label}>
            <span className={caption}>{strings.label}</span>
            <input
              name="label"
              defaultValue={item.label}
              maxLength={40}
              className={field}
            />
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            <span className={caption}>{strings.brand}</span>
            <input
              name="brand"
              defaultValue={item.brand}
              maxLength={80}
              className={field}
            />
          </label>
          <label className={label}>
            <span className={caption}>{strings.model}</span>
            <input
              name="model"
              defaultValue={item.model}
              maxLength={80}
              className={field}
            />
          </label>
        </div>
        <label className={label}>
          <span className={caption}>{strings.features}</span>
          <input
            name="features"
            defaultValue={item.features.join(", ")}
            className={field}
          />
        </label>
        <label className={label}>
          <span className={caption}>{strings.maxTempLabel}</span>
          <input
            name="maxTempC"
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            defaultValue={item.maxTempC ?? ""}
            className={field}
          />
        </label>
        <label className={label}>
          <span className={caption}>{strings.notes}</span>
          <input
            name="notes"
            defaultValue={item.notes}
            maxLength={300}
            className={field}
          />
        </label>
        <Button type="submit" disabled={pending}>
          {strings.save}
        </Button>
        <Button
          variant="ghost"
          disabled={pending}
          className="text-tomato"
          onClick={() =>
            start(async () => {
              await removeEquipmentAction(item.id);
              onClose();
            })
          }
        >
          {strings.delete}
        </Button>
      </form>
    </BottomSheet>
  );
}

/** Kitchen equipment (Figma frame 21): photo card and recognized appliances. */
export function EquipmentList({
  items,
  strings,
}: {
  items: Item[];
  strings: EquipmentStrings;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);

  async function identify(file: File) {
    setWorking(true);
    setError(null);
    try {
      const uploadId = await uploadPhoto(await prepareFile(file), "equipment");
      const result = await identifyEquipmentAction(uploadId);
      if (!result.ok) setError(result.reason);
    } catch (e) {
      setError(
        e instanceof Error && e.message === "too_large"
          ? "too_large"
          : "failed",
      );
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 px-5 pt-2 pb-4 md:px-7 xl:px-10">
      <section className="bg-turmeric flex flex-col gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white">
            <MaskIcon name="camera" size={22} />
          </span>
          <p className="text-small flex-1">{strings.intro}</p>
        </div>
        <Button disabled={working} onClick={() => fileRef.current?.click()}>
          {working ? strings.working : strings.takePhoto}
        </Button>
        {error && (
          <p role="alert" className="text-small font-semibold">
            {strings.errors[error]}
          </p>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          data-testid="equipment-photo-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void identify(file);
          }}
        />
      </section>

      {items.length === 0 && (
        <p className="text-small text-ink-muted px-1">{strings.empty}</p>
      )}

      <ul className="flex flex-col gap-3 xl:grid xl:grid-cols-2 xl:items-start">
        {items.map((item) => {
          const title = name(item, strings);
          const model = [item.brand, item.model].filter(Boolean).join(" ");
          return (
            <li
              key={item.id}
              className="border-line flex flex-col gap-2.5 rounded-2xl border bg-white p-3.5"
            >
              <div className="flex items-center gap-3">
                <IconBox icon={ICONS[item.applianceType]} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body font-semibold">{title}</span>
                  {model && (
                    <span className="text-small text-ink-muted">{model}</span>
                  )}
                </span>
                <button
                  type="button"
                  aria-label={strings.edit.replace("{name}", title)}
                  onClick={() => setEditing(item)}
                  className="flex p-1"
                >
                  <MaskIcon name="edit" size={18} />
                </button>
              </div>
              {(item.source === "ai" ||
                item.features.length > 0 ||
                item.maxTempC) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.source === "ai" && (
                    <span className="bg-basil-soft text-caption text-basil flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium">
                      <MaskIcon name="sparkle" size={12} />
                      {strings.aiBadge}
                    </span>
                  )}
                  {item.features.map((f) => (
                    <Chip key={f}>{f}</Chip>
                  ))}
                  {item.maxTempC && (
                    <Chip>
                      {strings.maxTemp.replace("{temp}", String(item.maxTempC))}
                    </Chip>
                  )}
                </div>
              )}
              {item.notes && (
                <p className="text-small text-ink-muted">{item.notes}</p>
              )}
            </li>
          );
        })}
      </ul>

      {editing && (
        <EditSheet
          key={editing.id}
          item={editing}
          strings={strings}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
