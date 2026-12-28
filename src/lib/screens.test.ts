import { describe, expect, it } from "vitest";
import { backStep, isDetail, parentOf, slideFor } from "./screens";

describe("Back", () => {
  it("leaves the app from the calendar and from the saved copy of it", () => {
    expect(backStep("/calendar", "/opportunities")).toEqual({ type: "exit" });
    expect(backStep("/offline", null)).toEqual({ type: "exit" });
  });

  it("takes every other public tab to the calendar, never through the tabs visited", () => {
    for (const tab of ["/opportunities", "/volunteer", "/zero-food-waste", "/auth/signin", "/"]) {
      expect(backStep(tab, "/volunteer"), tab).toEqual({ type: "go", to: "/calendar" });
    }
  });

  it("takes signed-in tabs to the first of them, and that one to the calendar", () => {
    const home = "/portal/my-tasks";
    expect(parentOf("/portal/volunteers", home)).toBe(home);
    expect(parentOf("/account", home)).toBe(home);
    expect(parentOf(home, home)).toBe("/calendar");
    expect(parentOf("/account", null)).toBe("/calendar");
  });

  it("returns from a screen to whatever opened it", () => {
    expect(backStep("/portal/calendar/events/1", "/portal/planner")).toEqual({ type: "history" });
    expect(backStep("/timetable", "/calendar")).toEqual({ type: "history" });
  });

  it("goes to the parent when a screen was opened from a link or a sign-in page", () => {
    expect(backStep("/portal/calendar/events/1", null)).toEqual({ type: "go", to: "/portal/calendar" });
    expect(backStep("/opportunities/food-bank", "/auth/callback")).toEqual({ type: "go", to: "/opportunities" });
    expect(backStep("/privacy", "/privacy")).toEqual({ type: "go", to: "/calendar" });
  });

  it("takes the calendar's and planner's other views to their tab", () => {
    expect(parentOf("/portal/calendar/list", "/portal/my-tasks")).toBe("/portal/calendar");
    expect(parentOf("/portal/planner/documents", "/portal/my-tasks")).toBe("/portal/planner");
  });
});

describe("slides", () => {
  it("pushes into a screen and pops out of it", () => {
    expect(slideFor("/calendar", "/timetable")).toBe("push");
    expect(slideFor("/portal/calendar", "/portal/calendar/events/1")).toBe("push");
    expect(slideFor("/portal/calendar/events/1", "/portal/calendar")).toBe("pop");
  });

  it("does not slide between tabs or views", () => {
    expect(slideFor("/calendar", "/opportunities")).toBeNull();
    expect(slideFor("/portal/calendar", "/portal/calendar/list")).toBeNull();
    expect(slideFor("/timetable", "/timetable")).toBeNull();
  });
});

describe("forms", () => {
  it("slide in, and go back to the list of forms", () => {
    expect(isDetail("/forms")).toBe(true);
    expect(isDetail("/forms/welfare")).toBe(true);
    expect(parentOf("/forms/welfare")).toBe("/forms");
    expect(parentOf("/forms")).toBe("/calendar");
  });
});
