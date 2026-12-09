"use client";

import Image from "next/image";
import { useOptimistic, useState, useTransition } from "react";
import { formatEur } from "@/lib/i18n/format";
import { setMonthlyCapAction } from "./actions";

/** The "Měsíční limit" pill: − 10 € +. */
export function CapStepper({
  cap,
  step,
  min,
  max,
  lang,
  strings,
}: {
  cap: number;
  step: number;
  min: number;
  max: number;
  lang: string;
  strings: {
    label: string;
    decrease: string;
    increase: string;
    failed: string;
  };
}) {
  const [optimistic, setOptimistic] = useOptimistic(cap);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  function change(next: number) {
    setFailed(false);
    startTransition(async () => {
      setOptimistic(next);
      try {
        await setMonthlyCapAction(next);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-small flex-1" id="cap-label">
          {strings.label}
        </span>
        <div
          role="group"
          aria-labelledby="cap-label"
          className="border-line flex items-center gap-2 rounded-full border px-1.5 py-1"
        >
          <button
            type="button"
            aria-label={strings.decrease}
            disabled={optimistic <= min}
            onClick={() => change(optimistic - step)}
            className="flex disabled:opacity-40"
          >
            <Image src="/icons/minus.svg" alt="" width={16} height={16} />
          </button>
          <output
            aria-live="polite"
            className="text-small font-semibold"
            data-testid="monthly-cap"
          >
            {formatEur(optimistic, lang)}
          </output>
          <button
            type="button"
            aria-label={strings.increase}
            disabled={optimistic >= max}
            onClick={() => change(optimistic + step)}
            className="flex disabled:opacity-40"
          >
            <Image src="/icons/plus.svg" alt="" width={16} height={16} />
          </button>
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
