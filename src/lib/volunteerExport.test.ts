import { describe, expect, it } from "vitest";
import type { Volunteer } from "@/lib/volunteers";
import { toCsv, toTsv } from "./volunteerExport";

const volunteer = (n: number, notes: string | null = null) =>
  ({
    id: String(n),
    name: `Person ${n}`,
    email: `p${n}@example.org`,
    study: null,
    commitment: "weekly",
    available_until: null,
    periods: [],
    free_times: [],
    interests: [],
    notes,
    created_at: "2026-10-01T10:00:00Z",
  }) as unknown as Volunteer;

describe("volunteer export", () => {
  it("keeps every row", () => {
    const many = Array.from({ length: 2500 }, (_, i) => volunteer(i));
    expect(toCsv(many).split("\n")).toHaveLength(2501);
    expect(toTsv(many).split("\n")).toHaveLength(2501);
  });

  it("quotes commas, quotes and line breaks in the CSV", () => {
    expect(toCsv([volunteer(1, 'Mornings, "mostly"\nnot Fridays')])).toContain('"Mornings, ""mostly""\nnot Fridays"');
  });

  it("keeps each person on one line, in columns, on the clipboard", () => {
    const [head, row] = toTsv([volunteer(1, "one\ttwo\r\nthree")]).split("\n");
    expect(row.split("\t")).toHaveLength(head.split("\t").length);
    expect(row).toContain("one two three");
  });

  it("never hands a spreadsheet a formula", () => {
    for (const note of ['=HYPERLINK("http://x.example","Hi")', "+44 7700 900000", "-1", "@SUM(A1)", "\t=1+1"]) {
      expect(toCsv([volunteer(1, note)])).toMatch(/,"?'\s*[=+\-@]/);
      expect(toTsv([volunteer(1, note)])).toMatch(/\t'\s*[=+\-@]/);
    }
    expect(toCsv([volunteer(1, "Free 9-5, a@b.org")])).not.toContain("'");
  });
});
