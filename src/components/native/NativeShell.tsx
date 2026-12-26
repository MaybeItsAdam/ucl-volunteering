"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { DEVICE_PLUGIN, hasPlugin, VolSocDevice } from "@/lib/native";
import { NativeBack } from "./NativeBack";
import { PullToRefresh } from "./PullToRefresh";
import { ScreenSlides } from "./ScreenSlides";
import { TabScroll } from "./TabScroll";

/**
 * What makes the phone app behave like one. Each part does nothing on the
 * website. Goes after the page in the tree, so it acts once the page has.
 */
export function NativeShell() {
  useEffect(() => {
    // Exported files hold personal data: don't leave them on the phone.
    if (hasPlugin(DEVICE_PLUGIN)) void VolSocDevice.clearExports().catch(() => undefined);
    // Keep a copy of the public calendar for opening without a connection.
    // Android only: an iPhone's web view needs app-bound domains for this.
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => undefined);
    }
  }, []);

  return (
    <>
      <NativeBack />
      <ScreenSlides />
      <TabScroll />
      <PullToRefresh />
    </>
  );
}
