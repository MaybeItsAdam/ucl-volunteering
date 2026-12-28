import { can, type AccessProfile } from "@/lib/access";

/**
 * The society's forms, which replace its Google Forms. A form is a list of
 * fields; the public page, the check on the server and the committee's
 * Responses page are all driven from it, so a question is changed here only.
 * Answers are stored as `{ [field.key]: string | string[] }`: keep a key once
 * it has answers, or they stop being shown.
 */

export type FieldType = "text" | "paragraph" | "radio" | "checkboxes" | "select" | "date" | "url";

export interface FormField {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
}

export type FormKey = "committee" | "partnership" | "feedback" | "welfare";

export interface SiteForm {
  key: FormKey;
  title: string;
  /** For search results; not shown on the page. */
  description: string;
  /** Takes a UCL sign-in, and keeps the sender's name and email with the answers. */
  signIn: boolean;
  /** Read by principals and admins only. */
  restricted: boolean;
  /** Said above the send button, when the sender needs to know it. */
  notice?: string;
  fields: readonly FormField[];
}

export const FORMS: readonly SiteForm[] = [
  {
    key: "committee",
    title: "Join the committee",
    description: "Apply for a role on the UCL Volunteering Society committee.",
    signIn: true,
    restricted: true,
    fields: [
      {
        key: "roles",
        label: "Which roles are you going for?",
        type: "checkboxes",
        required: true,
        options: ["Head of Medical Volunteering", "Head of Mentoring and Tutoring", "Secretary", "Social Secretary"],
      },
      {
        key: "experience",
        label: "Any experience of committees, organising or leading? Not needed, but helpful to know",
        type: "paragraph",
        required: true,
      },
      { key: "ideas", label: "Any ideas you want to share?", type: "paragraph" },
    ],
  },
  {
    key: "partnership",
    title: "Propose a project or partnership",
    description: "Suggest a one-off or regular volunteering opportunity to UCL Volunteering Society.",
    signIn: false,
    restricted: false,
    fields: [
      {
        key: "applicant",
        label: "Who are you?",
        type: "radio",
        required: true,
        options: ["External organisation or charity", "UCL student proposing a new project"],
      },
      { key: "contact_name", label: "Contact name", type: "text", required: true },
      { key: "contact", label: "Email address or phone number", type: "text", required: true },
      { key: "name", label: "Name of the organisation or project", type: "text", required: true },
      {
        key: "kind",
        label: "What kind of opportunity is it?",
        type: "radio",
        required: true,
        options: ["One-off event", "Regular commitment through the term"],
      },
      { key: "details", label: "What would volunteers do, and what is it for?", type: "paragraph", required: true },
      { key: "start_date", label: "Expected start date", type: "date" },
      {
        key: "volunteers",
        label: "How many student volunteers?",
        type: "select",
        options: ["1 to 5", "6 to 15", "16 to 30", "More than 30"],
      },
      { key: "documents", label: "Link to safeguarding policy, risk assessment or project documents", type: "url" },
    ],
  },
  {
    key: "feedback",
    title: "Send feedback",
    description: "Tell UCL Volunteering Society what went well and what didn't.",
    signIn: false,
    restricted: false,
    notice: "We don't ask who you are, so we can only reply if you leave a way to reach you.",
    fields: [
      { key: "event", label: "Which event did you go to?", type: "text" },
      { key: "feedback", label: "Your feedback, big or small", type: "paragraph", required: true },
      { key: "contact", label: "How to reach you, if you'd like to help us improve it", type: "text" },
    ],
  },
  {
    key: "welfare",
    title: "Raise a welfare concern",
    description: "Tell UCL Volunteering Society about a welfare concern.",
    signIn: false,
    restricted: true,
    notice:
      "Only the society's principals and site admins can read this. We don't ask who you are. This isn't watched around the clock: if someone is in immediate danger, call 999.",
    fields: [
      { key: "event", label: "Which event does this relate to?", type: "text", required: true },
      { key: "what", label: "What happened?", type: "paragraph", required: true },
      { key: "contact", label: "How can we reach you, if you'd like to talk about it?", type: "text" },
      {
        key: "publicise",
        label: "May we mention, always anonymously, that we are dealing with this?",
        type: "radio",
        options: ["Yes", "No"],
      },
    ],
  },
];

export const MAX_LENGTH: Record<"text" | "paragraph" | "url", number> = { text: 200, paragraph: 4000, url: 500 };

/** Sends one form takes in an hour, from everybody: a ceiling on a script filling the table. */
export const HOURLY_LIMIT = 200;

/** Sends one sender gets per form per clock hour. */
export const SENDER_HOURLY_LIMIT = 10;

/** Hidden field name left blank by people; non-empty values are silently dropped. */
export const HONEYPOT_KEY = "hp_check";

export type Answers = Record<string, string | string[]>;

export function findForm(key: unknown): SiteForm | null {
  return FORMS.find((f) => f.key === key) ?? null;
}

/** The forms whose responses someone may read and deal with. */
export function readableForms(profile: AccessProfile | null): SiteForm[] {
  if (!can(profile, "view_plan")) return [];
  return FORMS.filter((f) => !f.restricted || can(profile, "view_private_forms"));
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function isWebAddress(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** A sent form → the answers to store, or what's wrong with it. Unknown keys are dropped. */
export function parseAnswers(form: SiteForm, body: unknown): { value: Answers; error?: undefined } | { value?: undefined; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Send the form's answers" };
  const sent = body as Record<string, unknown>;
  const answers: Answers = {};

  for (const field of form.fields) {
    const raw = sent[field.key];
    const missing = { error: `Answer "${field.label}"` };

    if (field.type === "checkboxes") {
      const picked = field.options?.filter((o) => Array.isArray(raw) && raw.includes(o)) ?? [];
      if (picked.length) answers[field.key] = picked;
      else if (field.required) return missing;
      continue;
    }

    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) {
      if (field.required) return missing;
      continue;
    }
    if (field.type === "radio" || field.type === "select") {
      if (!field.options?.includes(value)) return missing;
    } else if (field.type === "date") {
      if (!isDate(value)) return { error: `"${field.label}" needs a date` };
    } else {
      if (value.length > MAX_LENGTH[field.type]) {
        return { error: `"${field.label}" can be ${MAX_LENGTH[field.type]} characters at most` };
      }
      if (field.type === "url" && !isWebAddress(value)) return { error: "The link needs to start with http:// or https://" };
    }
    answers[field.key] = value;
  }
  return { value: answers };
}
