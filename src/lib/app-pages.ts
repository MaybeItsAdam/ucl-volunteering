import { can, type AccessProfile } from "@/lib/access";

export type AppPage = "my_tasks" | "calendar" | "planner" | "directory" | "volunteers" | "responses" | "whats_on" | "members" | "settings";

export const APP_PAGE_HREFS: Record<AppPage, string> = {
  my_tasks: "/portal/my-tasks",
  calendar: "/portal/calendar",
  planner: "/portal/planner",
  directory: "/portal/directory",
  volunteers: "/portal/volunteers",
  responses: "/portal/responses",
  whats_on: "/portal/whats-on",
  members: "/portal/members",
  settings: "/account",
};

/**
 * The signed-in app's pages, in tab order; sign-in lands on the first. The
 * committee lands on the calendar. Someone signed in without a role lands on
 * What's on, the social impact societies' upcoming events.
 */
export function availablePages(profile: AccessProfile | null): AppPage[] {
  const pages: AppPage[] = [];
  if (can(profile, "view_plan")) pages.push("my_tasks", "calendar", "planner", "directory", "volunteers", "responses");
  if (can(profile, "view_whats_on")) pages.push("whats_on");
  if (can(profile, "manage_members")) pages.push("members");
  pages.push("settings");
  return pages;
}

/**
 * The committee's pages that earn a tab in the top bar beside the public
 * ones: What's on is the public calendar again, and Settings is in the
 * account menu.
 */
export function committeeTabs(pages: AppPage[]): AppPage[] {
  return pages.filter((p) => p !== "whats_on" && p !== "settings");
}

/** The committee's pages that keep a place on the phone's tab bar. */
const PHONE_TABS: AppPage[] = ["my_tasks", "calendar", "planner", "volunteers"];

/**
 * The phone's tab bar holds five things at most before the labels run into each
 * other, so a longer list keeps four and puts the rest behind "More".
 */
export function phoneTabs(pages: AppPage[]): { tabs: AppPage[]; more: AppPage[] } {
  if (pages.length <= 5) return { tabs: pages, more: [] };
  return {
    tabs: pages.filter((p) => PHONE_TABS.includes(p)),
    more: pages.filter((p) => !PHONE_TABS.includes(p)),
  };
}
