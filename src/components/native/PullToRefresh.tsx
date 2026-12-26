"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { inApp } from "@/lib/native";

/** Pull this far (after resistance) and letting go refreshes. */
const TRIGGER = 72;
const MAX = 110;
/** Long enough to see that something happened. */
const MIN_SHOWN_MS = 600;
// Things that own their own downward drag.
// (a pull that starts on a search box or a filter still counts).
const OWN_DRAG = ".leaflet-container, .modal-overlay, .app-tabs, .pub-nav, textarea, input[type=range], [data-no-swipe], [data-no-drag]";

function canPullFrom(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || window.scrollY > 0 || document.body.style.position === "fixed") return false;
  if (window.location.pathname === "/" || window.location.pathname.startsWith("/auth")) return false;
  if (target.closest(OWN_DRAG)) return false;
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollTop > 0 || getComputedStyle(el).touchAction === "none") return false;
  }
  return true;
}

/** Pull down from the top to fetch the page again, in the app (browsers have their own). */
export function PullToRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [holding, setHolding] = useState(false);
  const spinner = useRef<HTMLDivElement>(null);
  const busy = pending || holding;

  useEffect(() => {
    if (!inApp()) return;
    let start: { x: number; y: number } | null = null;
    let pull = 0;
    let timer = 0;

    const draw = (px: number, dragging: boolean) => {
      const el = spinner.current;
      if (!el) return;
      el.toggleAttribute("data-dragging", dragging);
      el.style.setProperty("--pull", `${px}px`);
      el.style.setProperty("--turn", `${px * 3}deg`);
      el.style.opacity = px ? String(Math.min(1, px / 40)) : "";
    };

    function onStart(event: TouchEvent) {
      const touch = event.touches[0];
      start = event.touches.length === 1 && canPullFrom(event.target) ? { x: touch.clientX, y: touch.clientY } : null;
      pull = 0;
    }
    function onMove(event: TouchEvent) {
      if (!start) return;
      // Something else (a drag in the planner) has taken the gesture.
      if (event.defaultPrevented || event.touches.length > 1) {
        start = null;
        pull = 0;
        draw(0, false);
        return;
      }
      const dx = Math.abs(event.touches[0].clientX - start.x);
      const dy = event.touches[0].clientY - start.y;
      if (pull === 0 && (dy < 8 || dx > dy)) {
        if (dy < -4 || dx > 12) start = null;
        return;
      }
      pull = Math.min(MAX, Math.max(0, dy) * 0.5);
      draw(pull, true);
    }
    function onEnd(event: TouchEvent) {
      if (!start) return;
      start = null;
      const enough = pull >= TRIGGER && event.type === "touchend";
      pull = 0;
      draw(0, false);
      if (!enough || !navigator.onLine) return;
      // The saved copy of the calendar has nothing to refresh: go to the real one.
      if (window.location.pathname === "/offline") return window.location.replace("/calendar");
      setHolding(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHolding(false), MIN_SHOWN_MS);
      startTransition(() => router.refresh());
    }

    const options = { passive: true };
    window.addEventListener("touchstart", onStart, options);
    window.addEventListener("touchmove", onMove, options);
    window.addEventListener("touchend", onEnd, options);
    window.addEventListener("touchcancel", onEnd, options);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  return (
    <div ref={spinner} className="pull-refresh" data-busy={busy || undefined} role="status">
      <RefreshCw size={18} aria-hidden="true" />
      {busy ? <span className="sr-only">Refreshing</span> : null}
    </div>
  );
}
