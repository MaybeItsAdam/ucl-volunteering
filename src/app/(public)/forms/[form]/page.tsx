import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { SiteFormFields } from "@/components/forms/SiteFormFields";
import { findForm } from "@/lib/forms";
import { breadcrumbs, pageMetadata } from "@/lib/seo";
import { getCurrentMember } from "@/lib/session";
import "@/components/forms/forms.css";

type Props = { params: Promise<{ form: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const form = findForm((await params).form);
  if (!form) return {};
  return pageMetadata({ title: form.title, description: form.description, path: `/forms/${form.key}` });
}

export default async function FormPage({ params }: Props) {
  const form = findForm((await params).form);
  if (!form) notFound();
  const member = form.signIn ? await getCurrentMember() : null;
  const path = `/forms/${form.key}`;

  return (
    <section className="page narrow">
      <JsonLd
        data={breadcrumbs([
          { name: "Forms", path: "/forms" },
          { name: form.title, path },
        ])}
      />
      <header className="page-head">
        <h1>{form.title}</h1>
      </header>
      {form.signIn && !member ? (
        <div>
          <a className="button primary" href={`/api/auth/start?next=${path}`}>
            Continue with UCL sign-in
          </a>
        </div>
      ) : (
        // Keyed, so moving between forms never carries answers across.
        <SiteFormFields key={form.key} form={form} signedInAs={member ? { name: member.name, email: member.email ?? "" } : null} />
      )}
      <div>
        <Link className="frm-back" href="/forms">
          All forms
        </Link>
      </div>
    </section>
  );
}
