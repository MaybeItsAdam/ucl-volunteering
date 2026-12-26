"use client";

import { useEffect, useRef } from "react";

/**
 * Whatever is open on top of the page (sheets, menus, popups), innermost last,
 * so Android's Back closes that before it goes anywhere.
 */
const layers: { close: () => void }[] = [];

/** Put something on top. Returns how to take it off again. */
export function openLayer(close: () => void): () => void {
  const layer = { close };
  layers.push(layer);
  return () => {
    const at = layers.indexOf(layer);
    if (at >= 0) layers.splice(at, 1);
  };
}

/** Close the top layer. False when nothing is open. */
export function closeTopLayer(): boolean {
  const top = layers.at(-1);
  if (!top) return false;
  top.close();
  return true;
}

export function useBackLayer(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    return openLayer(() => latest.current());
  }, [open]);
}
