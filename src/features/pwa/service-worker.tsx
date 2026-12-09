"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/** Pages kept for offline reading (the service worker has the same list). */
const WARM_PATHS = ["/", "/inventory", "/shopping"];

function post(message: unknown) {
  navigator.serviceWorker?.ready
    .then((registration) => registration.active?.postMessage(message))
    .catch(() => {});
}

/** Asks the service worker to save this page, and the main tabs, for offline. */
export function savePagesForOffline(
  paths: string[],
  { force = false }: { force?: boolean } = {},
) {
  if (!("serviceWorker" in navigator)) return;
  post({ type: "cache", paths, force });
}

/** Forgets every saved page, e.g. on sign-out. */
export function clearOfflinePages() {
  if (!("serviceWorker" in navigator)) return;
  post({ type: "clear" });
}

/**
 * Registers /sw.js in production builds and keeps the offline copies of
 * the visited page and the main tabs fresh.
 */
export function ServiceWorker() {
  const pathname = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (pathname.startsWith("/sign-in") || pathname.startsWith("/invite")) {
      return;
    }
    savePagesForOffline([...new Set([pathname, ...WARM_PATHS])]);
  }, [pathname]);

  return null;
}

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True while the browser reports no network. */
export function useIsOffline() {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );
}

/** A strip at the top while offline: saved data only, no changes. */
export function OfflineBanner({ text }: { text: string }) {
  const offline = useIsOffline();
  if (!offline) return null;
  return (
    <p
      role="status"
      className="bg-ink text-small sticky top-0 z-50 px-5 pt-[calc(env(safe-area-inset-top)+8px)] pb-2 text-center font-semibold text-white"
    >
      {text}
    </p>
  );
}
