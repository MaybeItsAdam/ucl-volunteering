"use client";

import { useEffect } from "react";

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Says how old the saved calendar is, and goes to the real one once there's a connection. */
export function SavedNotice({ savedAt }: { savedAt: string }) {
  useEffect(() => {
    const live = () => window.location.replace("/calendar");
    window.addEventListener("online", live);
    return () => window.removeEventListener("online", live);
  }, []);

  return (
    <p className="saved-notice muted small">
      Saved copy from {when.format(new Date(savedAt))}. <a href="/calendar">Try again</a>
    </p>
  );
}
