"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps the screen on while cooking. Returns whether the lock is held; the
 * browser drops it when the tab is hidden, so it is taken again on return.
 */
export function useWakeLock(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const take = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void sentinel.release();
          return;
        }
        setHeld(true);
        sentinel.addEventListener("release", () => setHeld(false));
      } catch {
        setHeld(false);
      }
    };
    void take();
    document.addEventListener("visibilitychange", take);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", take);
      void sentinel?.release();
    };
  }, []);
  return held;
}

export type Timer = {
  total: number;
  /** Seconds left when paused, or null while running. */
  left: number | null;
  /** Epoch ms when a running timer ends. */
  endsAt: number | null;
  done: boolean;
};

function beep() {
  try {
    const audio = new AudioContext();
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.2;
      osc.connect(gain).connect(audio.destination);
      osc.start(audio.currentTime + i * 0.4);
      osc.stop(audio.currentTime + i * 0.4 + 0.25);
    }
  } catch {
    // No audio: the vibration and the screen have to do.
  }
}

/** Countdown timers keyed by step, which keep running between screens. */
export function useTimers() {
  const [timers, setTimers] = useState<Record<number, Timer>>({});
  const [now, setNow] = useState(() => Date.now());
  const running = Object.values(timers).some((t) => t.endsAt != null);
  const timersRef = useRef(timers);
  useEffect(() => {
    timersRef.current = timers;
  }, [timers]);

  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      const at = Date.now();
      setNow(at);
      const finished = Object.entries(timersRef.current).filter(
        ([, t]) => t.endsAt != null && t.endsAt <= at,
      );
      if (finished.length === 0) return;
      setTimers((all) => {
        const next = { ...all };
        for (const [key, t] of finished) {
          next[Number(key)] = { ...t, endsAt: null, left: 0, done: true };
        }
        return next;
      });
      navigator.vibrate?.([300, 150, 300, 150, 300]);
      beep();
    }, 250);
    return () => clearInterval(tick);
  }, [running]);

  const secondsLeft = useCallback(
    (key: number, total: number) => {
      const t = timers[key];
      if (!t) return total;
      if (t.endsAt != null)
        return Math.max(0, Math.ceil((t.endsAt - now) / 1000));
      return t.left ?? total;
    },
    [timers, now],
  );

  const start = (key: number, total: number) => {
    const at = Date.now();
    setNow(at);
    setTimers((all) => {
      const t = all[key];
      const left = t && !t.done ? (t.left ?? total) : total;
      return {
        ...all,
        [key]: { total, left: null, endsAt: at + left * 1000, done: false },
      };
    });
  };
  const pause = (key: number) => {
    setTimers((all) => {
      const t = all[key];
      if (!t || t.endsAt == null) return all;
      const left = Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
      return { ...all, [key]: { ...t, endsAt: null, left } };
    });
  };
  const reset = (key: number) => {
    setTimers((all) => {
      const next = { ...all };
      delete next[key];
      return next;
    });
  };

  return { timers, secondsLeft, start, pause, reset };
}

/** 360 → "06:00", 3725 → "1:02:05". */
export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}
