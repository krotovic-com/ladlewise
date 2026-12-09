"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { useMediaQuery, WIDE } from "@/components/ui/use-media-query";
import { formatAmount } from "@/features/recipes/amount";
import type { RecipeView } from "@/features/recipes/server/recipes";
import { setStepAction } from "./actions";
import { ChatDrawer } from "./chat-drawer";
import { DoneScreen } from "./done-screen";
import type { CookView } from "./server/cook";
import type { Where } from "./server/chat";
import { ingredientsInStep } from "./step-ingredients";
import type { CookStrings } from "./strings";
import { formatClock, useTimers, useWakeLock } from "./use-cooking";

type Screen =
  | { kind: "table" }
  | { kind: "prep" }
  | { kind: "cook"; index: number }
  | { kind: "done" };

type Step = RecipeView["steps"][number];

function screensFor(recipe: RecipeView): Screen[] {
  const prep = recipe.steps.some((s) => s.phase === "prep");
  const cook = recipe.steps.filter((s) => s.phase === "cook");
  return [
    { kind: "table" },
    ...(prep ? [{ kind: "prep" } as const] : []),
    ...cook.map((_, index) => ({ kind: "cook", index }) as const),
    { kind: "done" },
  ];
}

const ICONS: [RegExp, string][] = [
  [/(trouba|troub|pečic)/i, "oven"],
  [/(pánev|pánv|hrn|kastrol|wok|plotn|varn)/i, "flame"],
  [/(nůž|prkén|struh)/i, "knife"],
  [/(váh|odměr)/i, "scale"],
  [/(misk|mís|talíř)/i, "utensils"],
];
const iconFor = (text: string, fallback: string) =>
  ICONS.find(([re]) => re.test(text))?.[1] ?? fallback;

/**
 * Cook mode (Figma 13–17): what to put on the table, the prep, one large
 * cooking step per screen with timers, an AI chat and, at the end, the
 * rating and inventory deduction. The screen stays on throughout.
 */
export function CookMode({
  view,
  lang,
  strings,
}: {
  view: CookView;
  lang: string;
  strings: CookStrings;
}) {
  const { recipe } = view;
  const screens = screensFor(recipe);
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, view.currentStep), screens.length - 1),
  );
  const [onTable, setOnTable] = useState<Set<number>>(() => new Set());
  const [prepDone, setPrepDone] = useState<Set<number>>(() => new Set());
  const [chat, setChat] = useState(false);
  const awake = useWakeLock();
  const wide = useMediaQuery(WIDE);
  const timers = useTimers();

  const screen = screens[index]!;
  const table = recipe.steps.filter((s) => s.phase === "table");
  const prep = recipe.steps.filter((s) => s.phase === "prep");
  const cook = recipe.steps.filter((s) => s.phase === "cook");
  const where: Where = screen.kind === "cook" ? screen.index + 1 : screen.kind;

  function go(next: number) {
    const clamped = Math.min(Math.max(0, next), screens.length - 1);
    setIndex(clamped);
    window.scrollTo({ top: 0 });
    void setStepAction(view.sessionId, clamped).catch(() => {});
  }

  if (screen.kind === "done") {
    return (
      <DoneScreen
        sessionId={view.sessionId}
        rows={view.deduct}
        initialRating={recipe.rating}
        lang={lang}
        strings={strings.done}
        units={strings.units}
      />
    );
  }

  const label =
    screen.kind === "table"
      ? strings.table.label
      : screen.kind === "prep"
        ? strings.prep.label
        : strings.step.label
            .replace("{n}", String(screen.index + 1))
            .replace("{total}", String(cook.length));

  const otherTimers = cook
    .map((step, i) => ({ step, i }))
    .filter(
      ({ step, i }) =>
        timers.timers[step.position]?.endsAt != null &&
        !(screen.kind === "cook" && screen.index === i),
    );

  const toggle = (set: Set<number>, value: number) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  return (
    <main className="flex min-h-dvh pt-[env(safe-area-inset-top)]">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-col gap-2.5 px-5 pt-1 pb-2 md:gap-4 md:px-7 md:pt-5 md:pb-4 xl:px-10 xl:pt-6">
          <div className="flex items-center gap-2.5 md:gap-3">
            <Link
              href={`/recipes/${recipe.id}`}
              aria-label={strings.close}
              className="bg-cream flex rounded-full p-2"
            >
              <MaskIcon name="x" size={20} />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-caption text-ink-muted hidden font-medium uppercase md:block">
                {recipe.title}
              </p>
              <p className="text-small md:font-display md:text-h2 md:text-ink text-ink-muted font-semibold">
                {label}
              </p>
            </div>
            {awake && (
              <span className="bg-basil-soft text-basil text-caption md:text-small flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium md:px-3.5 md:py-2">
                <MaskIcon name="sun" size={14} />
                {strings.awake}
              </span>
            )}
            {wide && (
              <button
                type="button"
                aria-pressed={chat}
                onClick={() => setChat(!chat)}
                className="bg-ink text-small flex items-center gap-2 rounded-full px-4 py-2 font-semibold text-white"
              >
                <MaskIcon name="sparkle" size={16} className="text-turmeric" />
                {strings.chat.open}
              </button>
            )}
          </div>
          <div
            role="progressbar"
            aria-label={strings.progress}
            aria-valuemin={1}
            aria-valuemax={screens.length - 1}
            aria-valuenow={index + 1}
            className="flex gap-1 md:gap-2"
          >
            {screens.slice(0, -1).map((s, i) => (
              <span key={i} className="flex flex-1 flex-col gap-1.5">
                <span
                  className={`h-1.5 rounded-[3px] ${i <= index ? "bg-turmeric" : "bg-line"}`}
                />
                {wide && (
                  <span
                    aria-hidden
                    className={`text-caption hidden truncate font-medium xl:block ${i === index ? "text-ink" : "text-ink-muted"}`}
                  >
                    {s.kind === "table"
                      ? strings.table.label
                      : s.kind === "prep"
                        ? strings.prep.label
                        : s.kind === "cook"
                          ? strings.step.short.replace(
                              "{n}",
                              String(s.index + 1),
                            )
                          : ""}
                  </span>
                )}
              </span>
            ))}
          </div>
          {otherTimers.map(({ step, i }) => (
            <button
              key={step.position}
              type="button"
              onClick={() =>
                go(screens.findIndex((s) => s.kind === "cook" && s.index === i))
              }
              className="bg-turmeric text-small flex items-center gap-2 self-start rounded-full px-3 py-1.5 font-semibold"
            >
              <MaskIcon name="clock" size={16} />
              {strings.timer.running.replace("{n}", String(i + 1))} ·{" "}
              {formatClock(
                timers.secondsLeft(step.position, step.timerSeconds!),
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-3.5 px-5 pt-3 pb-24 md:px-7 md:pb-7 xl:px-10 xl:pb-8">
          {screen.kind === "table" && (
            <div className="flex flex-col gap-3.5 md:grid md:grid-cols-[minmax(0,1fr)_280px] md:items-start md:gap-x-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-x-7">
              <div className="flex flex-col gap-3.5">
                <h1 className="font-display text-h1 xl:text-display font-bold">
                  {strings.table.title}
                </h1>
                <p className="text-small md:text-body text-ink-muted">
                  {strings.table.hint}
                </p>
                <section
                  aria-labelledby="table-ingredients"
                  className="flex flex-col gap-3.5"
                >
                  <h2
                    id="table-ingredients"
                    className="text-caption text-ink-muted font-medium uppercase"
                  >
                    {strings.table.ingredients.replace(
                      "{count}",
                      String(recipe.ingredients.length),
                    )}
                  </h2>
                  <ul className="grid grid-cols-2 gap-2 xl:grid-cols-4 xl:gap-3">
                    {recipe.ingredients.map((ingredient) => {
                      const checked = onTable.has(ingredient.position);
                      const amount = formatAmount(
                        ingredient,
                        1,
                        lang,
                        strings.units,
                      );
                      return (
                        <li key={ingredient.position}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label={`${strings.table.got}: ${ingredient.name}`}
                            onClick={() =>
                              setOnTable((s) => toggle(s, ingredient.position))
                            }
                            className={`flex h-full w-full items-center gap-2 rounded-[14px] p-2.5 text-left ${
                              checked
                                ? "bg-basil-soft"
                                : "border-line border bg-white"
                            }`}
                          >
                            <Check checked={checked} />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="text-small font-semibold">
                                {ingredient.name}
                              </span>
                              {amount && (
                                <span className="text-caption text-ink-muted font-medium">
                                  {amount}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
              {table.length > 0 && (
                <section
                  aria-labelledby="table-equipment"
                  className="md:border-line flex flex-col gap-1 md:rounded-[20px] md:border md:px-5 md:py-4"
                >
                  <h2
                    id="table-equipment"
                    className="text-caption text-ink-muted pb-2 font-medium uppercase"
                  >
                    {strings.table.equipment}
                  </h2>
                  <ul className="flex flex-col">
                    {table.map((step) => (
                      <li
                        key={step.position}
                        className="flex items-center gap-3 py-3"
                      >
                        <span className="bg-cream flex size-10 items-center justify-center rounded-xl">
                          <MaskIcon
                            name={iconFor(step.text, "utensils")}
                            size={20}
                          />
                        </span>
                        <span className="text-small flex-1 font-semibold">
                          {step.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {screen.kind === "prep" && (
            <>
              <h1 className="font-display text-h1 xl:text-display font-bold">
                {strings.prep.title}
              </h1>
              <p className="text-small md:text-body text-ink-muted">
                {strings.prep.hint}
              </p>
              <ul className="flex flex-col gap-3 md:grid md:grid-cols-2">
                {prep.map((step) => {
                  const checked = prepDone.has(step.position);
                  return (
                    <li key={step.position}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`${strings.prep.taskDone}: ${step.text}`}
                        onClick={() =>
                          setPrepDone((s) => toggle(s, step.position))
                        }
                        className={`flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ${
                          checked ? "bg-cream" : "border-line border bg-white"
                        }`}
                      >
                        <Check checked={checked} />
                        <span
                          className={`text-body flex-1 font-semibold ${checked ? "text-ink-muted line-through" : ""}`}
                        >
                          {step.text}
                        </span>
                        <MaskIcon
                          name={iconFor(step.text, "knife")}
                          size={20}
                          className="text-ink-muted"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {screen.kind === "cook" && (
            <CookStep
              key={screen.index}
              step={cook[screen.index]!}
              recipe={recipe}
              lang={lang}
              strings={strings}
              timers={timers}
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => setChat(true)}
          className="bg-ink text-small fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+108px)] flex items-center gap-2 rounded-full px-4 py-3 font-semibold text-white shadow-[0_6px_16px_rgba(41,28,5,0.25)] md:hidden"
        >
          <MaskIcon name="sparkle" size={18} className="text-turmeric" />
          {strings.chat.open}
        </button>

        <footer className="border-line sticky bottom-0 flex gap-2.5 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))] md:justify-end md:px-7 md:pb-5 xl:px-10">
          {screen.kind === "cook" && (
            <Button
              variant="secondary"
              className="w-auto"
              onClick={() => go(index - 1)}
            >
              {strings.step.back}
            </Button>
          )}
          <Button
            className="flex-1 md:max-w-[360px]"
            onClick={() => go(index + 1)}
          >
            {screen.kind === "table"
              ? strings.table.ready
              : screen.kind === "prep"
                ? strings.prep.done
                : screen.index === cook.length - 1
                  ? strings.step.finish
                  : strings.step.next}
          </Button>
        </footer>
      </div>

      <ChatDrawer
        open={chat}
        panel={wide}
        onClose={() => setChat(false)}
        sessionId={view.sessionId}
        initial={view.chat}
        where={where}
        whereLabel={
          where === "table"
            ? strings.chat.whereTable
            : where === "prep"
              ? strings.chat.wherePrep
              : strings.chat.where.replace("{n}", String(where))
        }
        recipeTitle={recipe.title}
        strings={strings.chat}
      />
    </main>
  );
}

function Check({ checked }: { checked: boolean }) {
  return (
    <span
      className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
        checked ? "bg-basil text-white" : "border-line border-2"
      }`}
    >
      {checked && <MaskIcon name="check" size={14} />}
    </span>
  );
}

function CookStep({
  step,
  recipe,
  lang,
  strings,
  timers,
}: {
  step: Step;
  recipe: RecipeView;
  lang: string;
  strings: CookStrings;
  timers: ReturnType<typeof useTimers>;
}) {
  const inline = ingredientsInStep(step.text, recipe.ingredients);
  const total = step.timerSeconds;
  const timer = timers.timers[step.position];
  const left = total ? timers.secondsLeft(step.position, total) : 0;
  const running = timer?.endsAt != null;
  const cook = recipe.steps.filter((s) => s.phase === "cook");
  const next = cook[cook.findIndex((s) => s.position === step.position) + 1];

  return (
    <div className="flex flex-col gap-3.5 md:grid md:grid-cols-[minmax(0,1fr)_300px] md:items-start md:gap-x-6 md:gap-y-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-x-8">
      <div className="flex flex-col gap-3.5 md:gap-5">
        <p className="text-caption text-ink-muted font-medium uppercase md:hidden">
          {recipe.title}
        </p>
        <h1 className="font-display text-[26px] leading-[34px] font-semibold md:text-[30px] md:leading-[40px] xl:text-[36px] xl:leading-[46px]">
          {step.text}
        </h1>
        {inline.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {inline.map((ingredient) => {
              const amount = formatAmount(ingredient, 1, lang, strings.units);
              return (
                <li
                  key={ingredient.position}
                  className="bg-cream text-small flex items-center gap-1.5 rounded-xl px-3 py-2"
                >
                  <span className="font-semibold">{ingredient.name}</span>
                  {amount && <span className="text-ink-muted">{amount}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-3.5 md:gap-4">
        {total != null && total > 0 && (
          <section
            aria-label={strings.timer.title}
            className="bg-turmeric flex flex-col items-center gap-3 rounded-3xl p-5"
          >
            <p className="text-small flex items-center gap-2 font-semibold">
              <MaskIcon name="clock" size={18} />
              {timer?.done ? strings.timer.done : strings.timer.title}
            </p>
            <p
              role="timer"
              aria-live="off"
              className="font-display text-[44px] leading-[52px] font-bold tabular-nums"
            >
              {formatClock(left)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  running
                    ? timers.pause(step.position)
                    : timers.start(step.position, total)
                }
                className="bg-ink text-body flex items-center gap-2 rounded-full px-5 py-3 font-semibold text-white"
              >
                <MaskIcon name={running ? "pause" : "play"} size={16} />
                {running
                  ? strings.timer.pause
                  : timer && !timer.done
                    ? strings.timer.resume
                    : strings.timer.start}
              </button>
              {timer && (
                <button
                  type="button"
                  onClick={() => timers.reset(step.position)}
                  className="text-body rounded-full bg-white/60 px-5 py-3 font-semibold"
                >
                  {strings.timer.reset}
                </button>
              )}
            </div>
          </section>
        )}
        {next && (
          <section className="bg-cream hidden flex-col gap-1.5 rounded-[20px] p-5 md:flex">
            <h2 className="text-caption text-ink-muted font-medium uppercase">
              {strings.step.upNext}
            </h2>
            <p className="text-body">{next.text}</p>
          </section>
        )}
      </div>
    </div>
  );
}
