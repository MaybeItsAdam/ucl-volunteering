import { describe, expect, it } from "vitest";
import { phoneTabs, type AppPage } from "./app-pages";

describe("phoneTabs", () => {
  it("shows everything when it fits", () => {
    expect(phoneTabs(["whats_on", "settings"])).toEqual({ tabs: ["whats_on", "settings"], more: [] });
  });

  it("keeps four of the committee's pages and puts the rest behind More", () => {
    const all: AppPage[] = ["my_tasks", "calendar", "planner", "directory", "volunteers", "whats_on", "members", "settings"];
    expect(phoneTabs(all)).toEqual({
      tabs: ["my_tasks", "calendar", "planner", "volunteers"],
      more: ["directory", "whats_on", "members", "settings"],
    });
  });
});
