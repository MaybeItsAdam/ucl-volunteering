import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findForm } from "./forms";
import { clientIp, deriveSenderKey, formSenderKey, normaliseIp } from "./formThrottle";

const SECRET = "a-test-session-secret-with-at-least-32-chars";
const welfare = findForm("welfare")!;
const feedback = findForm("feedback")!;
const committee = findForm("committee")!;

describe("normaliseIp", () => {
  it("normalises valid IPv4 addresses and rejects invalid ones", () => {
    expect(normaliseIp("198.51.100.42")).toBe("198.51.100.42");
    expect(normaliseIp("  0.0.0.0  ")).toBe("0.0.0.0");
    expect(normaliseIp("255.255.255.255")).toBe("255.255.255.255");

    expect(normaliseIp("")).toBeNull();
    expect(normaliseIp("256.0.0.1")).toBeNull();
    expect(normaliseIp("01.2.3.4")).toBeNull();
    expect(normaliseIp("1.2.3")).toBeNull();
    expect(normaliseIp("1.2.3.4.5")).toBeNull();
    expect(normaliseIp("not-an-ip")).toBeNull();
  });

  it("normalises IPv6 addresses to lowercase /64 prefixes across compression forms", () => {
    expect(normaliseIp("2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(normaliseIp("2001:DB8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(normaliseIp("2001:db8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(normaliseIp("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");

    expect(normaliseIp("::1")).toBe("0:0:0:0::/64");
    expect(normaliseIp("::")).toBe("0:0:0:0::/64");
    expect(normaliseIp("2001:db8::")).toBe("2001:db8:0:0::/64");
    expect(normaliseIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(normaliseIp("2001:db8::1:2:3:4:5")).toBe("2001:db8:0:1::/64");
  });

  it("converts IPv4-mapped IPv6 addresses to IPv4", () => {
    expect(normaliseIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normaliseIp("0:0:0:0:0:FFFF:203.0.113.7")).toBe("203.0.113.7");
    expect(normaliseIp("::ffff:cb00:7107")).toBe("203.0.113.7");
    expect(normaliseIp("::ffff:203.0.113.7")).toBe(normaliseIp("203.0.113.7"));
  });

  it("rejects malformed IPv6 addresses", () => {
    expect(normaliseIp("2001::db8::1")).toBeNull();
    expect(normaliseIp(":::")).toBeNull();
    expect(normaliseIp(":1:2:3:4:5:6:7")).toBeNull();
    expect(normaliseIp("1:2:3:4::5:6:7:8")).toBeNull();
    expect(normaliseIp("2001:db8::12345")).toBeNull();
    expect(normaliseIp("::ffff:999.0.0.1")).toBeNull();
    expect(normaliseIp("192.0.2.1::")).toBeNull();
  });
});

describe("clientIp", () => {
  it("prefers x-real-ip over x-forwarded-for", () => {
    const headers = new Headers({
      "x-real-ip": "203.0.113.1",
      "x-forwarded-for": "198.51.100.2, 10.0.0.1",
    });
    expect(clientIp(headers)).toBe("203.0.113.1");
  });

  it("falls back to the first entry of x-forwarded-for", () => {
    const headers = new Headers({
      "x-forwarded-for": " 2001:0db8:00aa:00bb::42 , 10.0.0.1 ",
    });
    expect(clientIp(headers)).toBe("2001:db8:aa:bb::/64");
  });

  it("returns null when no usable IP header is present", () => {
    expect(clientIp(new Headers())).toBeNull();
    expect(clientIp(new Headers({ "x-real-ip": "unknown", "x-forwarded-for": "bogus" }))).toBeNull();
  });
});

describe("sender key derivation", () => {
  let savedSecret: string | undefined;

  beforeEach(() => {
    savedSecret = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = SECRET;
  });

  afterEach(() => {
    if (savedSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = savedSecret;
  });

  it("derives distinct opaque HMAC keys per form for the same sender", () => {
    const headers = new Headers({ "x-real-ip": "203.0.113.9" });
    const welfareKey = formSenderKey(welfare, headers, null);
    const feedbackKey = formSenderKey(feedback, headers, null);

    expect(welfareKey).toMatch(/^[0-9a-f]{64}$/);
    expect(feedbackKey).toMatch(/^[0-9a-f]{64}$/);
    expect(welfareKey).not.toBe(feedbackKey);
    expect(welfareKey).not.toContain("203.0.113.9");
    expect(welfareKey).not.toContain("welfare");
  });

  it("maps same IPv6 /64 and IPv4-mapped IPv6 to the same key", () => {
    const v6a = formSenderKey(welfare, new Headers({ "x-real-ip": "2001:db8:abcd:1::1" }), null);
    const v6b = formSenderKey(welfare, new Headers({ "x-real-ip": "2001:0db8:ABCD:0001:9999::2" }), null);
    expect(v6a).toBe(v6b);

    const v4 = formSenderKey(welfare, new Headers({ "x-real-ip": "198.51.100.5" }), null);
    const mapped = formSenderKey(welfare, new Headers({ "x-real-ip": "::ffff:198.51.100.5" }), null);
    expect(v4).toBe(mapped);
  });

  it("uses member id for signIn forms and client IP for anonymous forms", () => {
    const ip1 = new Headers({ "x-real-ip": "203.0.113.1" });
    const ip2 = new Headers({ "x-real-ip": "203.0.113.2" });

    expect(formSenderKey(committee, ip1, "member-1")).toBe(formSenderKey(committee, ip2, "member-1"));
    expect(formSenderKey(committee, ip1, "member-1")).not.toBe(formSenderKey(committee, ip1, "member-2"));
    expect(formSenderKey(committee, ip1, null)).toBeNull();

    expect(formSenderKey(welfare, ip1, "member-1")).toBe(formSenderKey(welfare, ip1, "member-2"));
    expect(formSenderKey(welfare, new Headers(), "member-1")).toBeNull();
  });

  it("returns null when SESSION_SECRET is missing or shorter than 32 characters", () => {
    const headers = new Headers({ "x-real-ip": "203.0.113.1" });

    delete process.env.SESSION_SECRET;
    expect(formSenderKey(welfare, headers, null)).toBeNull();
    expect(deriveSenderKey("welfare", "ip:203.0.113.1")).toBeNull();

    process.env.SESSION_SECRET = "too-short-31-characters-1234567";
    expect(formSenderKey(welfare, headers, null)).toBeNull();

    process.env.SESSION_SECRET = "exact-32-characters-secret-12345";
    expect(formSenderKey(welfare, headers, null)).toMatch(/^[0-9a-f]{64}$/);
  });
});
