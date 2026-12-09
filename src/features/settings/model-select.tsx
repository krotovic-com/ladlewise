"use client";

import Image from "next/image";
import { useOptimistic, useState, useTransition } from "react";
import { setModelAction } from "./actions";
import { IconBox } from "./icon-box";

/** A native select dressed as the design's dropdown. Saves on change. */
export function ModelSelect({
  slot,
  label,
  value,
  options,
  failedText,
}: {
  slot: string;
  label: string;
  value: string;
  options: readonly { id: string; name: string }[];
  failedText: string;
}) {
  const [optimistic, setOptimistic] = useOptimistic(value);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();
  const id = `model-${slot}`;
  const current = options.find((o) => o.id === optimistic);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-small font-semibold">
        {label}
      </label>
      <div className="border-line focus-within:outline-basil relative flex items-center gap-2.5 rounded-md border bg-white px-3.5 py-3 focus-within:outline-2">
        <IconBox icon="sparkle" size="sm" />
        <span className="text-body min-w-0 flex-1">{current?.name}</span>
        <Image src="/icons/down.svg" alt="" width={18} height={18} />
        <select
          id={id}
          value={optimistic}
          onChange={(event) => {
            const model = event.target.value;
            setFailed(false);
            startTransition(async () => {
              setOptimistic(model);
              try {
                await setModelAction(slot, model);
              } catch {
                setFailed(true);
              }
            });
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
      {failed && (
        <p role="alert" className="text-small text-tomato">
          {failedText}
        </p>
      )}
    </div>
  );
}
