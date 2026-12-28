import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { JsonLd } from "@/components/JsonLd";
import { FORMS } from "@/lib/forms";
import { breadcrumbs, pageMetadata } from "@/lib/seo";
import "@/components/forms/forms.css";

export const metadata: Metadata = pageMetadata({
  title: "Forms",
  description:
    "Sign up to volunteer with UCL Volunteering Society, apply for its committee, propose a project, send feedback or raise a welfare concern.",
  path: "/forms",
});

export default function FormsPage() {
  const links = [
    { href: "/volunteer", title: "Sign up to volunteer" },
    ...FORMS.map((f) => ({ href: `/forms/${f.key}`, title: f.title })),
  ];
  return (
    <section className="page narrow">
      <JsonLd data={breadcrumbs([{ name: "Forms", path: "/forms" }])} />
      <header className="page-head">
        <h1>Forms</h1>
      </header>
      <ul className="frm-list">
        {links.map(({ href, title }) => (
          <li key={href}>
            <Link href={href}>
              {title}
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
