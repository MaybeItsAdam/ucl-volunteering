"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { slideFor } from "@/lib/screens";
import { canSlide, screenArrived, slide } from "@/lib/slide";

// Tabs and segmented views switch in place, as native ones do.
const SWITCHERS = ".pub-nav, .app-tabs, .app-more, .site-nav, .segmented, .subnav";

/** In the app, links into and out of a sub-screen slide. */
export function ScreenSlides() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => screenArrived(), [pathname]);

  useEffect(() => {
    // On the window, capturing: ahead of Next's own link handler, which leaves a prevented click alone.
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.closest(SWITCHERS)) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const kind = slideFor(window.location.pathname, url.pathname);
      if (!kind || !canSlide()) return;
      event.preventDefault();
      slide(kind, () => router.push(url.pathname + url.search + url.hash));
    }
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
