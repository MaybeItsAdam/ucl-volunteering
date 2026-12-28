import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryAdmin } from "@/components/directory/DirectoryAdmin";
import type { DirectoryEntry } from "@/lib/directory";
import { listDirectory } from "@/lib/directoryStore";
import { londonDayKey } from "@/lib/planTime";
import { requireCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Directory" };

export default async function DirectoryAdminPage() {
  await requireCapability("edit_plan");
  let entries: DirectoryEntry[] | null = [];
  try {
    entries = await listDirectory({ activeOnly: false });
  } catch (error) {
    console.error("[portal/directory]", error);
    entries = null;
  }

  return (
    <section className="page narrow">
      <header className="page-head">
        <span className="micro-label">Committee</span>
        <h1>Directory</h1>
      </header>
      <p className="muted small">
        Shown on <Link href="/opportunities">Volunteering in London</Link>. Press &ldquo;Still right&rdquo; once you&apos;ve checked a place
      </p>
      {entries === null ? (
        <div className="notice bad" role="alert">
          <strong>The directory couldn&apos;t be loaded</strong>
          <p>Reload the page to try again</p>
        </div>
      ) : (
        <DirectoryAdmin initial={entries} today={londonDayKey(new Date())} />
      )}
    </section>
  );
}
