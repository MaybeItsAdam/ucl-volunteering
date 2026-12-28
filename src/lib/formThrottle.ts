import { createHmac } from "node:crypto";
import type { FormKey, SiteForm } from "@/lib/forms";

/**
 * Server-only per-sender rate-limit key derivation for /api/forms.
 * Raw IPs are normalised in memory and HMAC-hashed before hitting Postgres so
 * neither the database nor logs ever hold a sender's IP address.
 */

const HMAC_DOMAIN = "volsoc:form-throttle:v1";
const MIN_SECRET_LENGTH = 32;

function parseIpv4Octets(raw: string): [number, number, number, number] | null {
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    octets.push(value);
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

function parseIpv6Side(side: string, allowIpv4Tail: boolean): number[] | null {
  const parts = side.split(":");
  const groups: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) return null;
    if (allowIpv4Tail && i === parts.length - 1 && part.includes(".")) {
      const octets = parseIpv4Octets(part);
      if (!octets) return null;
      groups.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      continue;
    }
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    groups.push(Number.parseInt(part, 16));
  }
  return groups;
}

function parseIpv6Groups(raw: string): number[] | null {
  const lower = raw.toLowerCase();
  const halves = lower.split("::");
  if (halves.length > 2) return null;

  if (halves.length === 1) {
    const groups = parseIpv6Side(halves[0], true);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = halves[0] ? parseIpv6Side(halves[0], false) : [];
  const right = halves[1] ? parseIpv6Side(halves[1], true) : [];
  if (!left || !right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

/**
 * Normalises an IP address for throttling:
 * - IPv4 -> canonical dotted decimal
 * - IPv4-mapped IPv6 (::ffff:0:0/96) -> its IPv4 address
 * - Other IPv6 -> lowercase /64 prefix (`a:b:c:d::/64`)
 */
export function normaliseIp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (!trimmed.includes(":")) {
    const octets = parseIpv4Octets(trimmed);
    return octets ? octets.join(".") : null;
  }

  const groups = parseIpv6Groups(trimmed);
  if (!groups) return null;

  const isIpv4Mapped =
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff;
  if (isIpv4Mapped) {
    return `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
  }

  return `${groups.slice(0, 4).map((g) => g.toString(16)).join(":")}::/64`;
}

/**
 * Client IP from Vercel's `x-real-ip` header, falling back to the first entry
 * of `x-forwarded-for`. Both are overwritten by Vercel at the edge.
 */
export function clientIp(headers: Headers): string | null {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    const normalised = normaliseIp(realIp);
    if (normalised) return normalised;
  }

  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ? normaliseIp(forwarded) : null;
}

/** Domain-separated HMAC-SHA256 key over form + sender identity, or null if SESSION_SECRET is unusable. */
export function deriveSenderKey(formKey: FormKey, identity: string, secret = process.env.SESSION_SECRET): string | null {
  if (!secret || secret.length < MIN_SECRET_LENGTH || !identity) return null;
  return createHmac("sha256", secret).update(`${HMAC_DOMAIN}\0${formKey}\0${identity}`).digest("hex");
}

/**
 * Per-sender throttle key for a form request, or null when no usable identity
 * or secret is available (callers skip per-sender throttling rather than
 * lumping unrelated senders together).
 */
export function formSenderKey(
  form: Pick<SiteForm, "key" | "signIn">,
  headers: Headers,
  memberId: string | null,
  secret = process.env.SESSION_SECRET,
): string | null {
  let identity: string | null;
  if (form.signIn) {
    identity = memberId ? `member:${memberId}` : null;
  } else {
    const ip = clientIp(headers);
    identity = ip ? `ip:${ip}` : null;
  }
  return identity ? deriveSenderKey(form.key, identity, secret) : null;
}
