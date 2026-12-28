"use client";

import { useState, type FormEvent } from "react";
import { HONEYPOT_KEY, MAX_LENGTH, type Answers, type FormField, type SiteForm } from "@/lib/forms";

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "done" } | { kind: "error"; message: string };

function Label({ field }: { field: FormField }) {
  return (
    <>
      {field.label}
      {!field.required && <span className="frm-optional"> (optional)</span>}
    </>
  );
}

function Field({ field, value, onChange }: { field: FormField; value: Answers[string] | undefined; onChange: (next: string | string[]) => void }) {
  const id = `frm-${field.key}`;
  if (field.type === "radio" || field.type === "checkboxes") {
    const picked = Array.isArray(value) ? value : value ? [value] : [];
    const many = field.type === "checkboxes";
    return (
      <fieldset>
        <legend>
          <Label field={field} />
        </legend>
        {field.options?.map((option) => (
          <label key={option} className="frm-option">
            <input
              type={many ? "checkbox" : "radio"}
              name={field.key}
              // A required group of checkboxes means "at least one".
              required={field.required && (!many || picked.length === 0)}
              checked={picked.includes(option)}
              onChange={() => {
                if (!many) onChange(option);
                else onChange(picked.includes(option) ? picked.filter((o) => o !== option) : [...picked, option]);
              }}
            />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>
    );
  }

  const text = typeof value === "string" ? value : "";
  return (
    <div className="field">
      <label htmlFor={id}>
        <Label field={field} />
      </label>
      {field.type === "paragraph" ? (
        <textarea id={id} required={field.required} maxLength={MAX_LENGTH.paragraph} value={text} onChange={(e) => onChange(e.target.value)} />
      ) : field.type === "select" ? (
        <select id={id} required={field.required} value={text} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose one</option>
          {field.options?.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={field.type}
          required={field.required}
          maxLength={field.type === "date" ? undefined : MAX_LENGTH[field.type]}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

/** Any of the forms in lib/forms.ts, and the thank-you once it's sent. */
export function SiteFormFields({ form, signedInAs }: { form: SiteForm; signedInAs: { name: string; email: string } | null }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus({ kind: "sending" });
    try {
      const res = await fetch(`/api/forms/${form.key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...answers, [HONEYPOT_KEY]: honeypot }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong, try again in a minute");
      setAnswers({});
      setStatus({ kind: "done" });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "Something went wrong" });
    }
  }

  if (status.kind === "done") {
    return (
      <div className="notice ok" role="status">
        <strong>Sent, thank you</strong>
      </div>
    );
  }

  return (
    <form className="frm" onSubmit={submit}>
      {signedInAs && (
        <p className="frm-notice">
          Sending as <strong>{signedInAs.name}</strong> ({signedInAs.email})
        </p>
      )}
      {form.fields.map((field) => (
        <Field
          key={field.key}
          field={field}
          value={answers[field.key]}
          onChange={(next) => setAnswers((a) => ({ ...a, [field.key]: next }))}
        />
      ))}
      <div className="pub-honeypot" aria-hidden="true">
        <label htmlFor="frm-hp-check">Leave this empty</label>
        <input
          id="frm-hp-check"
          name={HONEYPOT_KEY}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          data-bwignore="true"
          data-form-type="other"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>
      {form.notice && <p className="frm-notice">{form.notice}</p>}
      <p className="frm-notice">
        <a href="/privacy">How we use what you send</a>
      </p>
      {status.kind === "error" && (
        <div className="notice bad" role="alert">
          <strong>That didn&apos;t send</strong>
          <p>{status.message}</p>
        </div>
      )}
      <button type="submit" className="button primary" disabled={status.kind === "sending"}>
        {status.kind === "sending" ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
