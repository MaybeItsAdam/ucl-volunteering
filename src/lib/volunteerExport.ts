import { COMMITMENTS, freeSummary, INTERESTS, labelOf, PERIODS, RETIRED_INTERESTS, untilLabel, type Volunteer } from "@/lib/volunteers";

/** The volunteer register as a table, for the CSV and the clipboard. */

/** The date they're around until, or the terms they ticked before there was one. */
export function untilText(v: Volunteer): string {
  if (v.available_until) return untilLabel(v.available_until);
  return v.periods.map((p) => labelOf(PERIODS, p)).join(", ");
}

const HEAD = ["Name", "Email", "Course and year", "How often", "Around until", "Free in the week", "Interests", "Notes", "Signed up"];

/** People write their own name, course and notes. A leading apostrophe stops a spreadsheet running one as a formula. */
const plain = (value: string) => (/^\s*[=+\-@]/.test(value) ? `'${value}` : value);

function table(rows: Volunteer[]): string[][] {
  return [
    HEAD,
    ...rows.map((v) =>
      [
        v.name,
        v.email,
        v.study ?? "",
        labelOf(COMMITMENTS, v.commitment),
        untilText(v),
        freeSummary(v.free_times).join("; "),
        v.interests.map((i) => labelOf([...INTERESTS, ...RETIRED_INTERESTS], i)).join("; "),
        v.notes ?? "",
        v.created_at.slice(0, 10),
      ].map(plain),
    ),
  ];
}

const csvCell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function toCsv(rows: Volunteer[]): string {
  return table(rows)
    .map((line) => line.map(csvCell).join(","))
    .join("\n");
}

/** Tab-separated, which pastes into a spreadsheet's columns. A cell's own tabs and line breaks become spaces. */
export function toTsv(rows: Volunteer[]): string {
  return table(rows)
    .map((line) => line.map((cell) => cell.replace(/[\t\r\n]+/g, " ")).join("\t"))
    .join("\n");
}
