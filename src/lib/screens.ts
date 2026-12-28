/**
 * How the app's screens sit on top of each other, for Android's Back button and
 * the slide between screens. Pure, so it can be tested.
 */

/** A screen you open from another one and go back from: it slides in and out. */
export function isDetail(path: string): boolean {
  return (
    path === "/timetable" ||
    path === "/privacy" ||
    path === "/forms" ||
    path.startsWith("/forms/") ||
    path.startsWith("/opportunities/") ||
    path.startsWith("/portal/calendar/events/")
  );
}

/**
 * The screen Back goes to, or null when there's nowhere left and Back should
 * put the app away. The app starts on /calendar. `portalHome` is the first of
 * the signed-in tabs, when they're on screen: the other tabs go back to it, and
 * it goes back to the calendar.
 */
export function parentOf(path: string, portalHome: string | null = null): string | null {
  // /offline is the saved copy of the calendar.
  if (path === "/calendar" || path === "/offline") return null;
  if (path.startsWith("/opportunities/")) return "/opportunities";
  if (path.startsWith("/forms/")) return "/forms";
  if (path.startsWith("/portal/calendar/")) return "/portal/calendar";
  if (path.startsWith("/portal/planner/")) return "/portal/planner";
  const signedInScreen = path === "/account" || path.startsWith("/portal/");
  if (signedInScreen && portalHome && path !== portalHome) return portalHome;
  return "/calendar";
}

export type BackStep = { type: "exit" } | { type: "history" } | { type: "go"; to: string };

/**
 * What one press of Back does once nothing is open on top. A screen opened from
 * another returns to it (`previous`, the history entry underneath); everything
 * else goes to its parent, so tabs never pile up.
 */
export function backStep(path: string, previous: string | null, portalHome: string | null = null): BackStep {
  const parent = parentOf(path, portalHome);
  if (parent === null) return { type: "exit" };
  const returnable =
    previous !== null && previous !== path && previous !== "/" && !previous.startsWith("/auth") && !previous.startsWith("/api/");
  if (isDetail(path) && returnable) return { type: "history" };
  return { type: "go", to: parent };
}

export type Slide = "push" | "pop";

/** Which way a link from one screen to another slides, if it does. */
export function slideFor(from: string, to: string): Slide | null {
  if (from === to) return null;
  if (isDetail(to)) return "push";
  if (isDetail(from)) return "pop";
  return null;
}
