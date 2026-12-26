"use client";

import { inApp } from "@/lib/native";
import type { Slide } from "@/lib/screens";

// The old screen stays put while the next one loads; past this it just appears.
const WAIT_MS = 700;

let arrived: (() => void) | null = null;

/** The next screen is in the page. */
export function screenArrived() {
  arrived?.();
  arrived = null;
}

export function canSlide(): boolean {
  return (
    inApp() &&
    typeof document.startViewTransition === "function" &&
    window.matchMedia("(max-width: 768px)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    navigator.onLine
  );
}

/** Run a navigation with a push or pop slide, where the app can. */
export function slide(kind: Slide | null, navigate: () => void) {
  if (!kind || !canSlide()) return navigate();
  const root = document.documentElement;
  root.dataset.nav = kind;
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => {
          transition.skipTransition();
          screenArrived();
        }, WAIT_MS);
        arrived = () => {
          window.clearTimeout(timer);
          resolve();
        };
        navigate();
      }),
  );
  transition.ready.catch(() => undefined);
  void transition.finished.finally(() => {
    delete root.dataset.nav;
  });
}
