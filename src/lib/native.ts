"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * What the phone app can do that the website can't. The app loads the live
 * site, so installed apps are often older than this code: check a plugin is
 * there before using it, and have something that works without it.
 */

/** Inside the app, any version of it. */
export const inApp = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-app");

export const hasPlugin = (name: string) => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable(name);

export interface PhoneEvent {
  title: string;
  /** Milliseconds since 1970. All-day events run from midnight UTC on the first day to midnight after the last. */
  start: number;
  end: number;
  allDay: boolean;
  location?: string;
  notes?: string;
}

/** Our own small plugin: VolSocDevicePlugin.java and ios/App/App/AppDelegate.swift. */
export const VolSocDevice = registerPlugin<{
  /** Opens the phone's own "new event" screen, filled in. */
  addEvent(event: PhoneEvent): Promise<void>;
  /** Writes a temporary file and opens the share sheet on it. */
  shareFile(file: { name: string; type: string; text: string }): Promise<void>;
  /** Removes files left by earlier shares. */
  clearExports(): Promise<void>;
}>("VolSocDevice");

export const DEVICE_PLUGIN = "VolSocDevice";

export type SaveResult = "shared" | "downloaded" | "copied";

/**
 * Give the person a file. A browser downloads it; the app opens the share
 * sheet. The Android web view ignores downloads, so an app without the plugin
 * gets the whole text on the clipboard instead. Throws if none of that worked.
 */
export async function saveTextFile(file: { name: string; type: string; text: string; clipboard?: string }): Promise<SaveResult> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([file.text], { type: `${file.type};charset=utf-8` }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
    return "downloaded";
  }
  if (hasPlugin(DEVICE_PLUGIN)) {
    await VolSocDevice.shareFile({ name: file.name, type: file.type, text: file.text });
    return "shared";
  }
  await navigator.clipboard.writeText(file.clipboard ?? file.text);
  return "copied";
}
