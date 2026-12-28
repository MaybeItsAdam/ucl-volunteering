import type { Metadata } from "next";
import Link from "next/link";
import { ResponseActions } from "@/components/forms/ResponseActions";
import { profileOf } from "@/lib/access";
import { readableForms, type Answers, type SiteForm } from "@/lib/forms";
import { requireCapability } from "@/lib/session";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import "@/components/forms/forms.css";

export const metadata: Metadata = { title: "Responses" };

const SHOWN = 200;

interface Submission {
  id: string;
  answers: Answers;
  handled_at: string | null;
  created_at: string;
  sender: { name: string; email: string | null } | null;
}

const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

/** Open responses first, then the newest; null when they couldn't be read. */
async function load(form: SiteForm): Promise<{ rows: Submission[]; total: number } | null> {
  const { data, error, count } = await getSupabaseAdmin()
    .from("form_submissions")
    .select("id,answers,handled_at,created_at,sender:members!form_submissions_member_id_fkey(name,email)", { count: "exact" })
    .eq("form", form.key)
    .order("handled_at", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(SHOWN);
  if (error) {
    console.error(`[forms] couldn't load ${form.key}: ${error.message}`);
    return null;
  }
  return { rows: data as unknown as Submission[], total: count ?? data.length };
}

async function openCount(form: SiteForm): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from("form_submissions")
    .select("*", { count: "exact", head: true })
    .eq("form", form.key)
    .is("handled_at", null);
  if (error) console.error(`[forms] couldn't count ${form.key}: ${error.message}`);
  return count ?? 0;
}

export default async function ResponsesPage({ searchParams }: { searchParams: Promise<{ form?: string | string[] }> }) {
  const member = await requireCapability("view_plan");
  const forms = readableForms(profileOf(member));
  const asked = (await searchParams).form;
  const form = forms.find((f) => f.key === asked) ?? forms[0];

  const configured = isSupabaseConfigured();
  const counts = configured ? await Promise.all(forms.map(openCount)) : forms.map(() => 0);
  const list = configured ? await load(form) : { rows: [], total: 0 };

  return (
    <section className="page narrow">
      <header className="page-head">
        <h1>Responses</h1>
      </header>
      <nav className="frm-tabs" aria-label="Forms">
        {forms.map((f, i) => (
          <Link key={f.key} href={`/portal/responses?form=${f.key}`} aria-current={f.key === form.key ? "page" : undefined}>
            {TAB_NAMES[f.key]}
            {counts[i] > 0 && <span aria-label={`${counts[i]} to do`}>({counts[i]})</span>}
          </Link>
        ))}
      </nav>
      {!list ? (
        <p className="notice bad" role="alert">
          Couldn&apos;t load the responses. Reload to try again.
        </p>
      ) : list.rows.length === 0 ? (
        <p className="muted">No responses yet.</p>
      ) : (
        <ul className="frm-responses">
          {list.rows.map((row) => (
            <li key={row.id}>
              <p className="frm-meta">
                <span>
                  {row.sender ? (
                    <>
                      <strong>{row.sender.name}</strong> {row.sender.email}
                    </>
                  ) : (
                    <strong>{when.format(new Date(row.created_at))}</strong>
                  )}
                </span>
                <span>
                  {row.sender && `${when.format(new Date(row.created_at))} `}
                  {row.handled_at ? "Done" : ""}
                </span>
              </p>
              <dl className="frm-answers">
                {form.fields.map((field) => {
                  const value = row.answers[field.key];
                  if (!value) return null;
                  return (
                    <div key={field.key}>
                      <dt>{field.label}</dt>
                      <dd>
                        {Array.isArray(value) ? (
                          value.join(", ")
                        ) : field.type === "url" ? (
                          <a href={value} target="_blank" rel="noreferrer">
                            {value}
                          </a>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <ResponseActions id={row.id} handled={Boolean(row.handled_at)} />
            </li>
          ))}
        </ul>
      )}
      {list && list.total > list.rows.length && (
        <p className="muted">
          Showing {list.rows.length} of {list.total}.
        </p>
      )}
    </section>
  );
}

const TAB_NAMES: Record<SiteForm["key"], string> = {
  committee: "Applications",
  partnership: "Partnerships",
  feedback: "Feedback",
  welfare: "Welfare",
};
