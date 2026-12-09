"use client";

import { useSyncExternalStore } from "react";

/** Tailwind's md breakpoint: tablets and wider. */
export const WIDE = "(min-width: 48rem)";

/** Tailwind's xl breakpoint with a mouse: desktops. */
export const DESKTOP = "(min-width: 80rem) and (pointer: fine)";

/**
 * Whether a CSS media query matches. Always false while rendering on the
 * server, so layouts start from the phone version and switch after hydration.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
