"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { App } from "@capacitor/app";
import { closeTopLayer } from "@/lib/layers";
import { hasPlugin } from "@/lib/native";
import { backStep, slideFor } from "@/lib/screens";
import { slide } from "@/lib/slide";

/** The path of the history entry underneath this one, when the web view can say. */
function previousPath(): string | null {
  const nav = (window as { navigation?: { currentEntry: { index: number } | null; entries(): { url: string | null }[] } }).navigation;
  const index = nav?.currentEntry?.index ?? 0;
  const url = index > 0 ? nav?.entries()[index - 1]?.url : null;
  if (!url) return null;
  const parsed = new URL(url);
  return parsed.origin === window.location.origin ? parsed.pathname : null;
}

/**
 * Android's Back button. Without a listener the app plugin only goes back
 * through history, and on the first screen does nothing, so the app can't be
 * left. This closes whatever is open, then goes up a screen, and at the
 * calendar puts the app away. Every installed app has the plugin already.
 */
export function NativeBack() {
  const router = useRouter();

  useEffect(() => {
    if (!hasPlugin("App")) return;
    const listener = App.addListener("backButton", () => {
      if (closeTopLayer()) return;
      const path = window.location.pathname;
      const portalHome = document.querySelector(".app-tabs a")?.getAttribute("href") ?? null;
      const step = backStep(path, previousPath(), portalHome);
      if (step.type === "exit") {
        void App.minimizeApp();
      } else if (step.type === "history") {
        slide("pop", () => window.history.back());
      } else if (!navigator.onLine) {
        // A client-side move would wait for signal; a whole page opens the saved copy.
        window.location.replace(step.to);
      } else {
        slide(slideFor(path, step.to), () => router.replace(step.to));
      }
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [router]);

  return null;
}
