"use client";

import { useState, type MouseEvent } from "react";
import { Capacitor } from "@capacitor/core";
import { Download } from "lucide-react";
import { saveTextFile } from "@/lib/native";

const URL_PATH = "/api/account/export";

/**
 * Everything held about you, as a file. A plain download link in a browser; in
 * the app, whose web view ignores downloads, the file goes to the share sheet.
 */
export function DownloadData() {
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function share(event: MouseEvent) {
    if (!Capacitor.isNativePlatform()) return;
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(URL_PATH, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "volsoc-my-data.json";
      const result = await saveTextFile({ name, type: "application/json", text: await res.text() });
      if (result === "copied") setNote({ text: "This version of the app can't save files, so your data is on the clipboard. Paste it into a note to keep it" });
    } catch {
      setNote({ text: "Couldn't get your data here. Sign in at uclvolunteering.org in your browser and download it there", bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <a className="button" href={URL_PATH} download onClick={share} aria-busy={busy || undefined}>
        <Download size={16} aria-hidden="true" /> Download my data
      </a>
      {note && (
        <p className={note.bad ? "notice bad" : "notice info"} role="status">
          {note.text}
        </p>
      )}
    </>
  );
}
