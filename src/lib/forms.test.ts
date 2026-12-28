import { describe, expect, it } from "vitest";
import { findForm, FORMS, parseAnswers, readableForms } from "./forms";

const partnership = findForm("partnership")!;
const good = {
  applicant: "External organisation or charity",
  contact_name: " Sam ",
  contact: "sam@example.org",
  name: "Example Kitchen",
  kind: "One-off event",
  details: "Cooking",
};

describe("parseAnswers", () => {
  it("trims answers, leaves blanks out and drops unknown keys", () => {
    expect(parseAnswers(partnership, { ...good, start_date: "", member_id: "x" }).value).toEqual({ ...good, contact_name: "Sam" });
  });

  it("asks for what's required", () => {
    expect(parseAnswers(partnership, { ...good, details: "  " }).error).toContain("What would volunteers do");
    expect(parseAnswers(findForm("committee")!, { experience: "None", roles: [] }).error).toContain("roles");
    expect(parseAnswers(partnership, null).error).toBeDefined();
  });

  it("only takes listed options, real dates and web links", () => {
    expect(parseAnswers(partnership, { ...good, kind: "Forever" }).error).toBeDefined();
    expect(parseAnswers(partnership, { ...good, start_date: "2027-02-30" }).error).toBeDefined();
    expect(parseAnswers(partnership, { ...good, documents: "javascript:alert(1)" }).error).toBeDefined();
    expect(parseAnswers(partnership, { ...good, start_date: "2027-02-01", documents: "https://example.org/a" }).value).toBeDefined();
    const roles = parseAnswers(findForm("committee")!, { experience: "None", roles: ["Secretary", "King"] });
    expect(roles.value?.roles).toEqual(["Secretary"]);
  });

  it("limits how long an answer can be", () => {
    expect(parseAnswers(partnership, { ...good, contact_name: "a".repeat(201) }).error).toBeDefined();
  });
});

describe("readableForms", () => {
  const keys = (role: "committee" | "principal" | "admin" | null) => readableForms({ governanceRole: role }).map((f) => f.key);

  it("keeps welfare concerns and applications from the wider committee", () => {
    expect(keys("committee")).toEqual(["partnership", "feedback"]);
    expect(keys("principal")).toEqual(FORMS.map((f) => f.key));
    expect(keys("admin")).toEqual(FORMS.map((f) => f.key));
  });

  it("shows nothing without a committee seat", () => {
    expect(keys(null)).toEqual([]);
    expect(readableForms(null)).toEqual([]);
  });
});
