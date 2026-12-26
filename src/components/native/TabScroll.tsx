"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { inApp } from "@/lib/native";
import { isDetail } from "@/lib/screens";

/**
 * Put the scroll back, and hold it there while the page settles: the portal
 * shows a short skeleton first, and Next scrolls to the top when the real page
 * lands. A touch ends it at once.
 */
function restoreScroll(top: number): () => void {
  const started = performance.now();
  let timer = 0;
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener("touchstart", stop);
  };
  const tick = () => {
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: "instant" });
    const age = performance.now() - started;
    const short = document.documentElement.scrollHeight - window.innerHeight < top;
    if (age < 1200 || (short && age < 4000)) timer = window.setTimeout(tick, 50);
    else stop();
  };
  window.addEventListener("touchstart", stop, { passive: true });
  tick();
  return stop;
}

/** In the app, each tab is where you left it when you come back. */
export function TabScroll() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  const saved = useRef(new Map<string, number>());

  useEffect(() => {
    if (!inApp()) return;
    const remember = () => {
      // An open sheet pins the body, which reads as the top of the page.
      if (document.body.style.position !== "fixed") saved.current.set(shown.current, window.scrollY);
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, []);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (!inApp() || isDetail(pathname)) return;
    const top = saved.current.get(pathname);
    const query = new URLSearchParams(window.location.search);
    // A link to a particular day or event decides for itself where to open.
    if (!top || window.location.hash || query.has("event") || query.has("week")) return;
    return restoreScroll(top);
  }, [pathname]);

  return null;
}
