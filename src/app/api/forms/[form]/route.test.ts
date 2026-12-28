import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FORMS, HONEYPOT_KEY, HOURLY_LIMIT, SENDER_HOURLY_LIMIT } from "@/lib/forms";
import type { Member } from "@/lib/types";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  getCurrentMember: vi.fn<() => Promise<Member | null>>(),
  getSupabaseAdmin: vi.fn(),
  isSupabaseConfigured: vi.fn<() => boolean>(),
}));

vi.mock("@/lib/session", () => ({
  getCurrentMember: mocks.getCurrentMember,
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
  isSupabaseConfigured: mocks.isSupabaseConfigured,
}));

const TEST_SECRET = "test-session-secret-for-form-route-at-least-32-chars";

interface InsertedRow {
  form: string;
  member_id: string | null;
  answers: Record<string, unknown>;
}

function createFakeDb(options?: {
  initialCount?: number;
  countError?: { message: string } | null;
  throttleError?: { message: string } | null;
  insertError?: { message: string } | null;
}) {
  const submissions: InsertedRow[] = [];
  const hits = new Map<string, number>();
  const initialCount = options?.initialCount ?? 0;

  const insertSpy = vi.fn(async (row: InsertedRow) => {
    if (options?.insertError) return { error: options.insertError };
    submissions.push(row);
    return { error: null };
  });

  const rpcSpy = vi.fn(async (fn: string, args: { p_sender: string; p_limit: number }) => {
    if (fn !== "take_form_slot") throw new Error(`Unexpected rpc: ${fn}`);
    if (options?.throttleError) return { data: null, error: options.throttleError };
    const next = (hits.get(args.p_sender) ?? 0) + 1;
    hits.set(args.p_sender, next);
    return { data: next <= args.p_limit, error: null };
  });

  const db = {
    from: (table: string) => {
      if (table !== "form_submissions") throw new Error(`Unexpected table: ${table}`);
      return {
        select: () => ({
          eq: (_col: string, formKey: string) => ({
            gte: async () => {
              if (options?.countError) return { count: null, error: options.countError };
              const count = initialCount + submissions.filter((row) => row.form === formKey).length;
              return { count, error: null };
            },
          }),
        }),
        insert: insertSpy,
      };
    },
    rpc: rpcSpy,
  };

  return { db, submissions, hits, insertSpy, rpcSpy };
}

function makeRequest(form: string, body: Record<string, unknown>, headers?: Record<string, string>) {
  return new Request(`https://uclvolunteering.org/api/forms/${form}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function postForm(form: string, body: Record<string, unknown>, headers?: Record<string, string>) {
  return POST(makeRequest(form, body, headers), { params: Promise.resolve({ form }) });
}

function fakeMember(id: string): Member {
  return {
    id,
    toolbox_user_id: `tb-${id}`,
    email: `${id}@ucl.ac.uk`,
    name: `Member ${id}`,
    governance_role: null,
    governance_role_locked: false,
    colour: "purple",
    created_at: new Date(0).toISOString(),
    last_seen_at: null,
  };
}

const welfareAnswers = { event: "Food run", what: "A volunteer slipped on wet stairs" };
const committeeAnswers = { roles: ["Secretary"], experience: "Ran a society last year" };

describe("POST /api/forms/[form]", () => {
  let savedSecret: string | undefined;

  beforeEach(() => {
    savedSecret = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = TEST_SECRET;
    mocks.isSupabaseConfigured.mockReturnValue(true);
    mocks.getCurrentMember.mockResolvedValue(null);
  });

  afterEach(() => {
    if (savedSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = savedSecret;
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("never uses HONEYPOT_KEY as a form field key", () => {
    expect(HONEYPOT_KEY).toBe("hp_check");
    for (const form of FORMS) {
      for (const field of form.fields) {
        expect(field.key).not.toBe(HONEYPOT_KEY);
      }
    }
  });

  it("caps one sender while another still gets through, and never inserts for a refused sender", async () => {
    const fake = createFakeDb();
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);

    for (let i = 0; i < SENDER_HOURLY_LIMIT; i++) {
      const res = await postForm("welfare", welfareAnswers, { "x-real-ip": "203.0.113.10" });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    expect(fake.submissions).toHaveLength(SENDER_HOURLY_LIMIT);

    const refused = await postForm("welfare", welfareAnswers, { "x-real-ip": "203.0.113.10" });
    expect(refused.status).toBe(429);
    const refusedBody = (await refused.json()) as { error: string };
    expect(refusedBody.error).toContain("support@uclvolunteering.org");
    expect(refusedBody.error).toMatch(/sent a lot/i);
    expect(fake.submissions).toHaveLength(SENDER_HOURLY_LIMIT);
    expect(fake.insertSpy).toHaveBeenCalledTimes(SENDER_HOURLY_LIMIT);

    const otherSender = await postForm("welfare", welfareAnswers, { "x-real-ip": "203.0.113.11" });
    expect(otherSender.status).toBe(200);
    expect(fake.submissions).toHaveLength(SENDER_HOURLY_LIMIT + 1);
  });

  it("enforces the overall HOURLY_LIMIT ceiling before taking a sender slot", async () => {
    const fake = createFakeDb({ initialCount: HOURLY_LIMIT });
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);

    const res = await postForm("welfare", welfareAnswers, { "x-real-ip": "198.51.100.20" });
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("support@uclvolunteering.org");
    expect(fake.rpcSpy).not.toHaveBeenCalled();
    expect(fake.insertSpy).not.toHaveBeenCalled();
    expect(fake.submissions).toHaveLength(0);
  });

  it("throttles signIn forms by member id rather than IP", async () => {
    const fake = createFakeDb();
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);
    mocks.getCurrentMember.mockResolvedValue(fakeMember("member-a"));

    for (let i = 0; i < SENDER_HOURLY_LIMIT; i++) {
      const res = await postForm("committee", committeeAnswers, { "x-real-ip": `203.0.113.${i + 1}` });
      expect(res.status).toBe(200);
    }

    const refused = await postForm("committee", committeeAnswers, { "x-real-ip": "198.51.100.99" });
    expect(refused.status).toBe(429);
    expect(fake.submissions).toHaveLength(SENDER_HOURLY_LIMIT);

    mocks.getCurrentMember.mockResolvedValue(fakeMember("member-b"));
    const allowed = await postForm("committee", committeeAnswers, { "x-real-ip": "203.0.113.1" });
    expect(allowed.status).toBe(200);
    expect(fake.submissions).toHaveLength(SENDER_HOURLY_LIMIT + 1);
  });

  it("returns generic 500 without logging identity when take_form_slot fails", async () => {
    const fake = createFakeDb({ throttleError: { message: "connection lost" } });
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await postForm("welfare", welfareAnswers, { "x-real-ip": "198.51.100.77" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Something went wrong, try again in a minute" });
    expect(fake.insertSpy).not.toHaveBeenCalled();
    expect(errSpy).toHaveBeenCalledTimes(1);
    const logged = String(errSpy.mock.calls[0][0]);
    expect(logged).toContain("welfare");
    expect(logged).not.toContain("198.51.100.77");
  });

  it("skips per-sender limit when no usable IP or SESSION_SECRET is present", async () => {
    const fake = createFakeDb();
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);

    const noIpRes = await postForm("welfare", welfareAnswers);
    expect(noIpRes.status).toBe(200);
    expect(fake.rpcSpy).not.toHaveBeenCalled();

    delete process.env.SESSION_SECRET;
    const noSecretRes = await postForm("welfare", welfareAnswers, { "x-real-ip": "203.0.113.44" });
    expect(noSecretRes.status).toBe(200);
    expect(fake.rpcSpy).not.toHaveBeenCalled();
    expect(fake.submissions).toHaveLength(2);
  });

  it("silently discards a filled hp_check, writes nothing, and warns with only the form key", async () => {
    const fake = createFakeDb();
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const res = await postForm(
      "welfare",
      { ...welfareAnswers, [HONEYPOT_KEY]: "https://spam.example" },
      { "x-real-ip": "203.0.113.55" },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fake.insertSpy).not.toHaveBeenCalled();
    expect(fake.rpcSpy).not.toHaveBeenCalled();
    expect(fake.submissions).toHaveLength(0);

    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0][0]);
    expect(logged).toContain("welfare");
    expect(logged).not.toContain("203.0.113.55");
    expect(logged).not.toContain("spam.example");
    expect(logged).not.toContain(welfareAnswers.what);
  });

  it("no longer discards submissions that include a website key", async () => {
    const fake = createFakeDb();
    mocks.getSupabaseAdmin.mockReturnValue(fake.db);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const res = await postForm(
      "welfare",
      { ...welfareAnswers, website: "https://example.org" },
      { "x-real-ip": "203.0.113.55" },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fake.submissions).toHaveLength(1);
    expect(fake.submissions[0].answers).toEqual(welfareAnswers);
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
