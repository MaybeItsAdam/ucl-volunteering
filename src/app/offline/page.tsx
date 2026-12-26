import type { Metadata } from "next";
import { PublicCalendar } from "@/components/public/PublicCalendar";
import { PublicNav } from "@/components/public/PublicNav";
import { listCommunityEvents, type CommunityEvent, type CommunitySociety } from "@/lib/communityEvents";
import { londonDayKey, mondayOf } from "@/lib/planTime";
import { noIndex } from "@/lib/seo";
import { isSupabaseConfigured } from "@/lib/supabase";
import { toolboxUrl } from "@/lib/toolbox";
import "@/components/plan/plan.css";
import "@/components/public/public.css";

/**
 * The copy of the public calendar the app keeps for opening without a
 * connection (public/sw.js). It must stay the same for everyone: it is stored
 * on the phone, so never read the session or anything about the reader here,
 * and keep it outside the layouts that do.
 */
export const metadata: Metadata = { title: "Volunteering calendar", ...noIndex };
export const dynamic = "force-dynamic";

export default async function OfflinePage() {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://uclvolunteering.org").replace(/\/+$/, "");
  const now = new Date();

  let societies: CommunitySociety[] = [];
  let events: CommunityEvent[] = [];
  let loaded = true;
  if (isSupabaseConfigured()) {
    try {
      ({ societies, events } = await listCommunityEvents(now));
    } catch (error) {
      console.error(`[offline] couldn't load events: ${error instanceof Error ? error.message : error}`);
      loaded = false;
    }
  }

  return (
    // The worker only keeps a copy that carries data-offline-ok.
    <div className="pub-shell" data-offline-ok={loaded ? "" : undefined}>
      <PublicNav signedIn />
      <main className="pub-main">
        <section className="page cal-page">
          <PublicCalendar
            societies={societies}
            events={events}
            initialWeek={mondayOf(londonDayKey(now))}
            initialView="week"
            initialQuery=""
            initialEvent={null}
            feedUrl={`${appUrl}/calendar.ics`}
            toolboxCalendarUrl={`${toolboxUrl()}/calendar`}
            now={now.toISOString()}
            savedAt={now.toISOString()}
          />
        </section>
      </main>
    </div>
  );
}
