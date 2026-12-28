"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, BookUser, CalendarRange, CircleCheckBig, Ellipsis, HeartHandshake, Inbox, ListChecks, Settings, Users } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { APP_PAGE_HREFS, phoneTabs, type AppPage } from "@/lib/app-pages";

export const PAGE_META: Record<AppPage, { label: string; icon: typeof Users }> = {
  my_tasks: { label: "My tasks", icon: CircleCheckBig },
  directory: { label: "Directory", icon: BookOpen },
  calendar: { label: "Schedule", icon: CalendarRange },
  planner: { label: "Planner", icon: ListChecks },
  volunteers: { label: "Volunteers", icon: BookUser },
  responses: { label: "Responses", icon: Inbox },
  whats_on: { label: "What's on", icon: HeartHandshake },
  members: { label: "Members", icon: Users },
  settings: { label: "Settings", icon: Settings },
};

function pageForPath(pages: AppPage[], pathname: string): AppPage {
  return (
    pages.find((page) => pathname === APP_PAGE_HREFS[page] || pathname.startsWith(`${APP_PAGE_HREFS[page]}/`)) ??
    pages[0]
  );
}

type AppNav = {
  pages: AppPage[];
  /** The tab to show as current: the one just tapped, before its page has arrived. */
  active: AppPage;
  go: (page: AppPage) => void;
};

const AppNavContext = createContext<AppNav | null>(null);

export function useAppNav(): AppNav {
  const nav = useContext(AppNavContext);
  if (!nav) throw new Error("useAppNav must be used inside AppNavProvider");
  return nav;
}

/**
 * Which tab is current, shared by the tab bar, the title bar and the swipe
 * gesture. A tap or swipe moves the highlight and the title at once rather than
 * when the server answers, which is most of what makes a tab bar feel instant.
 */
export function AppNavProvider({ pages, children }: { pages: AppPage[]; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // Tied to the path it was chosen from, so it lapses by itself once the page changes.
  const [pending, setPending] = useState<{ page: AppPage; from: string } | null>(null);
  const active = pending && pending.from === pathname ? pending.page : pageForPath(pages, pathname);

  function go(page: AppPage) {
    if (page === active) return;
    setPending({ page, from: pathname });
    router.push(APP_PAGE_HREFS[page]);
  }

  return <AppNavContext.Provider value={{ pages, active, go }}>{children}</AppNavContext.Provider>;
}

export function AppTabs() {
  const pathname = usePathname();
  const { pages, active, go } = useAppNav();
  const [moreOpen, setMoreOpen] = useState(false);
  if (pages.length < 2) return null;
  const { tabs, more } = phoneTabs(pages);

  return (
    <>
      <nav className="app-tabs" aria-label="Sections">
        {tabs.map((page) => {
          const { label, icon: Icon } = PAGE_META[page];
          const href = APP_PAGE_HREFS[page];
          return (
            <Link
              key={page}
              href={href}
              className={page === active ? "active" : undefined}
              aria-current={page === active ? "page" : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                // Tapping the current tab again takes you back to the top of it.
                if (page === active && pathname === href) window.scrollTo({ top: 0 });
                else go(page);
              }}
            >
              <span className="app-tab-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="app-tab-label">{label}</span>
            </Link>
          );
        })}
        {more.length > 0 && (
          <button
            type="button"
            className={more.includes(active) ? "active" : undefined}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
          >
            <span className="app-tab-icon">
              <Ellipsis size={18} aria-hidden="true" />
            </span>
            <span className="app-tab-label">More</span>
          </button>
        )}
      </nav>
      {/* Outside the bar, so the sheet takes neither its styles nor its stacking order. */}
      {moreOpen && (
        <Sheet onClose={() => setMoreOpen(false)} labelledBy="app-more-title">
          <h3 id="app-more-title">More</h3>
          <ul className="app-more">
            {more.map((page) => {
              const { label, icon: Icon } = PAGE_META[page];
              return (
                <li key={page}>
                  <Link
                    href={APP_PAGE_HREFS[page]}
                    aria-current={page === active ? "page" : undefined}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      setMoreOpen(false);
                      go(page);
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
    </>
  );
}
