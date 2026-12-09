"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ChipButton } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import type { TasteProfile } from "@/lib/db/json-types";
import { saveTasteProfileAction } from "./actions";
import {
  ALLERGY_PRESETS,
  CUISINE_PRESETS,
  DIET_PRESETS,
  MAX_ENTRY_LENGTH,
  SKILL_LEVELS,
} from "./presets";
import type { TasteStrings } from "./strings";

const same = (a: string, b: string) =>
  a.toLocaleLowerCase("cs") === b.toLocaleLowerCase("cs");
const has = (list: string[], value: string) => list.some((v) => same(v, value));
const toggle = (list: string[], value: string) =>
  has(list, value) ? list.filter((v) => !same(v, value)) : [...list, value];
const without = (list: string[], value: string) =>
  list.filter((v) => !same(v, value));

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-caption text-ink-muted font-medium uppercase">
      {children}
    </h2>
  );
}

/** A small form: one text field and an add button. */
function AddField({
  label,
  placeholder,
  button,
  onAdd,
  autoFocus,
}: {
  label: string;
  placeholder: string;
  button: string;
  onAdd: (value: string) => void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim()) return;
        onAdd(value.trim());
        setValue("");
      }}
    >
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-small text-ink-muted">{label}</span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          maxLength={MAX_ENTRY_LENGTH}
          autoFocus={autoFocus}
          className="border-line text-body rounded-xl border px-3 py-2.5"
        />
      </label>
      <button
        type="submit"
        className="bg-ink text-body rounded-xl px-4 py-2.5 font-semibold text-white"
      >
        {button}
      </button>
    </form>
  );
}

/**
 * Taste profile (Figma frame 20). Preset choices are stored as keys, the
 * person's own entries as typed; custom diets or allergies count as allergies.
 */
export function TasteForm({
  initial,
  equipmentSummary,
  strings,
}: {
  initial: TasteProfile;
  equipmentSummary: string;
  strings: TasteStrings;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState(initial);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [addingDislike, setAddingDislike] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  const set = (patch: Partial<TasteProfile>) =>
    setProfile((p) => ({ ...p, ...patch }));
  const remove = (name: string) => strings.remove.replace("{name}", name);

  const dietLabel = (v: string) =>
    (strings.diet as Record<string, string>)[v] ?? v;
  const allergyLabel = (v: string) =>
    (strings.allergy as Record<string, string>)[v] ?? v;
  const cuisineLabel = (v: string) =>
    (strings.cuisine as Record<string, string>)[v] ?? v;
  const customCuisines = profile.cuisines.filter(
    (c) => !(CUISINE_PRESETS as readonly string[]).includes(c),
  );

  function save() {
    setFailed(false);
    startSaving(async () => {
      try {
        await saveTasteProfileAction(profile);
        router.push("/settings");
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-3.5 px-5 pt-2 pb-4 md:px-7 xl:px-10">
        <p className="text-small text-ink-muted">{strings.intro}</p>

        <SectionTitle>{strings.rulesTitle}</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {profile.diets.map((d) => (
            <ChipButton
              key={`d-${d}`}
              variant="warning"
              aria-label={remove(dietLabel(d))}
              onClick={() => set({ diets: without(profile.diets, d) })}
            >
              {dietLabel(d)} ×
            </ChipButton>
          ))}
          {profile.allergies.map((a) => (
            <ChipButton
              key={`a-${a}`}
              variant="warning"
              aria-label={remove(allergyLabel(a))}
              onClick={() => set({ allergies: without(profile.allergies, a) })}
            >
              {allergyLabel(a)} ×
            </ChipButton>
          ))}
          <ChipButton onClick={() => setRulesOpen(true)}>
            {strings.add}
          </ChipButton>
        </div>

        <SectionTitle>{strings.dislikesTitle}</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {profile.dislikes.map((d) => (
            <ChipButton
              key={d}
              variant="selected"
              aria-label={remove(d)}
              onClick={() => set({ dislikes: without(profile.dislikes, d) })}
            >
              {d} ×
            </ChipButton>
          ))}
          {!addingDislike && (
            <ChipButton onClick={() => setAddingDislike(true)}>
              {strings.add}
            </ChipButton>
          )}
        </div>
        {addingDislike && (
          <AddField
            label={strings.dislikeLabel}
            placeholder={strings.dislikePlaceholder}
            button={strings.addButton}
            autoFocus
            onAdd={(value) => {
              if (!has(profile.dislikes, value)) {
                set({ dislikes: [...profile.dislikes, value] });
              }
              setAddingDislike(false);
            }}
          />
        )}

        <SectionTitle>{strings.cuisinesTitle}</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {[...CUISINE_PRESETS, ...customCuisines].map((c) => {
            const on = has(profile.cuisines, c);
            return (
              <ChipButton
                key={c}
                variant={on ? "selected" : "default"}
                aria-pressed={on}
                onClick={() => set({ cuisines: toggle(profile.cuisines, c) })}
              >
                {cuisineLabel(c)}
              </ChipButton>
            );
          })}
        </div>

        <SectionTitle>{strings.usualTitle}</SectionTitle>
        <div className="flex flex-col">
          <div className="border-line flex items-center gap-3 border-b py-3">
            <span className="text-body flex-1">{strings.servings}</span>
            <span className="border-line flex items-center gap-2 rounded-full border px-1.5 py-1">
              <button
                type="button"
                aria-label={strings.servingsLess}
                disabled={profile.servings <= 1}
                onClick={() => set({ servings: profile.servings - 1 })}
                className="flex disabled:opacity-40"
              >
                <MaskIcon name="minus" size={16} />
              </button>
              <span
                aria-live="polite"
                className="text-small min-w-4 text-center font-semibold"
              >
                {profile.servings}
              </span>
              <button
                type="button"
                aria-label={strings.servingsMore}
                disabled={profile.servings >= 20}
                onClick={() => set({ servings: profile.servings + 1 })}
                className="flex disabled:opacity-40"
              >
                <MaskIcon name="plus" size={16} />
              </button>
            </span>
          </div>
          <div className="border-line flex items-center gap-3 border-b py-3">
            <span className="text-body flex-1">{strings.skill}</span>
            <span
              role="radiogroup"
              aria-label={strings.skill}
              className="flex gap-1.5"
            >
              {SKILL_LEVELS.map((level) => (
                <ChipButton
                  key={level}
                  role="radio"
                  aria-checked={profile.skillLevel === level}
                  variant={
                    profile.skillLevel === level ? "selected" : "default"
                  }
                  onClick={() => set({ skillLevel: level })}
                  className="px-3"
                >
                  {strings.skillLevel[level]}
                </ChipButton>
              ))}
            </span>
          </div>
          <Link
            href="/settings/equipment"
            className="flex items-center gap-3 py-3"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body">{strings.equipmentTitle}</span>
              <span className="text-small text-ink-muted">
                {equipmentSummary}
              </span>
            </span>
            <Image src="/icons/chev.svg" alt="" width={18} height={18} />
          </Link>
        </div>
      </div>

      <footer className="border-line sticky bottom-0 flex flex-col gap-2 border-t bg-white px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)] md:px-7 xl:px-10">
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.failed}
          </p>
        )}
        <Button
          onClick={save}
          disabled={saving}
          className="w-full md:ml-auto md:w-auto md:min-w-[240px]"
        >
          {saving ? strings.saving : strings.save}
        </Button>
      </footer>

      <BottomSheet
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        label={strings.rulesSheet}
      >
        <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
          <h2 className="font-display text-h2">{strings.rulesSheet}</h2>
          <section className="flex flex-col gap-2">
            <h3 className="text-caption text-ink-muted font-medium uppercase">
              {strings.diets}
            </h3>
            <div className="flex flex-wrap gap-2">
              {DIET_PRESETS.map((d) => {
                const on = has(profile.diets, d);
                return (
                  <ChipButton
                    key={d}
                    variant={on ? "warning" : "default"}
                    aria-pressed={on}
                    onClick={() => set({ diets: toggle(profile.diets, d) })}
                  >
                    {strings.diet[d]}
                  </ChipButton>
                );
              })}
            </div>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-caption text-ink-muted font-medium uppercase">
              {strings.allergies}
            </h3>
            <div className="flex flex-wrap gap-2">
              {ALLERGY_PRESETS.map((a) => {
                const on = has(profile.allergies, a);
                return (
                  <ChipButton
                    key={a}
                    variant={on ? "warning" : "default"}
                    aria-pressed={on}
                    onClick={() =>
                      set({ allergies: toggle(profile.allergies, a) })
                    }
                  >
                    {strings.allergy[a]}
                  </ChipButton>
                );
              })}
            </div>
          </section>
          <AddField
            label={strings.customRule}
            placeholder={strings.customRulePlaceholder}
            button={strings.addButton}
            onAdd={(value) => {
              if (
                !has(profile.allergies, value) &&
                !has(profile.diets, value)
              ) {
                set({ allergies: [...profile.allergies, value] });
              }
            }}
          />
          <Button
            variant="secondary"
            onClick={() => setRulesOpen(false)}
            className="w-full"
          >
            {strings.done}
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
