"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Mark a response done (or open it again), and delete it. */
export function ResponseActions({ id, handled }: { id: string; handled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function send(init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/form-submissions/${id}`, init);
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong, try again");
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || refreshing;
  return (
    <>
      <div className="frm-actions">
        <button
          type="button"
          className="button"
          disabled={disabled}
          onClick={() =>
            send({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ handled: !handled }) })
          }
        >
          {handled ? "Reopen" : "Mark done"}
        </button>
        <button
          type="button"
          className="button danger"
          disabled={disabled}
          onClick={() => {
            if (window.confirm("Delete this response? It can't be brought back.")) void send({ method: "DELETE" });
          }}
        >
          Delete
        </button>
      </div>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
