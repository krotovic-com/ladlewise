"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ChipButton } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { tweakRecipeAction } from "./actions";
import type { TweakStrings } from "./strings";

/** "Upravit s AI": ask for a change, the recipe is rewritten in place. */
export function TweakSheet({
  recipeId,
  open,
  onClose,
  strings,
}: {
  recipeId: string;
  open: boolean;
  onClose: () => void;
  strings: TweakStrings;
}) {
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [error, setError] = useState<keyof TweakStrings["errors"] | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <BottomSheet open={open} onClose={onClose} label={strings.title}>
      <form
        className="flex w-full flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          startTransition(async () => {
            const result = await tweakRecipeAction(recipeId, request);
            if (result.ok) {
              setRequest("");
              onClose();
              router.refresh();
            } else setError(result.error);
          });
        }}
      >
        <h2 className="font-display text-h2 font-semibold">{strings.title}</h2>
        <label className="text-small flex flex-col gap-1 font-semibold">
          {strings.label}
          <input
            required
            maxLength={200}
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder={strings.placeholder}
            className="text-body border-line rounded-md border p-3.5 font-normal"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {strings.suggestions.map((suggestion) => (
            <ChipButton
              key={suggestion}
              variant={request === suggestion ? "selected" : "default"}
              onClick={() => setRequest(suggestion)}
            >
              {suggestion}
            </ChipButton>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-small text-tomato">
            {strings.errors[error]}
          </p>
        )}
        {pending ? (
          <p
            role="status"
            className="bg-basil-soft text-basil text-small flex items-center gap-2.5 rounded-2xl p-3"
          >
            <MaskIcon name="sparkle" size={20} className="animate-pulse" />
            {strings.working}
          </p>
        ) : (
          <Button type="submit" disabled={!request.trim()}>
            {strings.submit}
          </Button>
        )}
      </form>
    </BottomSheet>
  );
}
