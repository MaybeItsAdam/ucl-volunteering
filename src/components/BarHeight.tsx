"use client";

import { useEffect, useRef } from "react";

/**
 * Sticky things sit under the top bar, whose height depends on how many links
 * wrap; 56px is one row and paddingTop is the safe area.
 */
export function BarHeight() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const bar = ref.current?.parentElement;
    if (!bar || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const update = () => {
      const px = Math.max(0, bar.offsetHeight - (parseFloat(getComputedStyle(bar).paddingTop) || 0) - 56);
      root.style.setProperty("--bar-extra", `${px}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.style.removeProperty("--bar-extra");
    };
  }, []);

  return <span hidden ref={ref} />;
}
