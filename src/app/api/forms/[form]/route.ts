import { NextResponse } from "next/server";
import { readJson } from "@/app/api/plan/http";
import { findForm, HONEYPOT_KEY, HOURLY_LIMIT, parseAnswers, SENDER_HOURLY_LIMIT } from "@/lib/forms";
import { formSenderKey } from "@/lib/formThrottle";
import { getCurrentMember } from "@/lib/session";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

/**
 * One of the forms at /forms being sent. Only a form that takes a sign-in
 * records who sent it. `HONEYPOT_KEY` is a hidden field people never see: a bot
 * that fills it gets a convincing yes and nothing is written.
 */
export async function POST(request: Request, { params }: { params: Promise<{ form: string }> }) {
  const form = findForm((await params).form);
  if (!form) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const member = form.signIn ? await getCurrentMember() : null;
  if (form.signIn && !member) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "This form isn't open yet" }, { status: 503 });

  const { body, error } = await readJson(request);
  if (error) return error;
  if (body && typeof body === "object" && !Array.isArray(body) && (body as Record<string, unknown>)[HONEYPOT_KEY]) {
    console.warn(`[forms] honeypot filled for ${form.key}`);
    return NextResponse.json({ ok: true });
  }

  const parsed = parseAnswers(form, body);
  if (!parsed.value) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const db = getSupabaseAdmin();
  const failed = () => NextResponse.json({ error: "Something went wrong, try again in a minute" }, { status: 500 });

  const { count, error: countError } = await db
    .from("form_submissions")
    .select("*", { count: "exact", head: true })
    .eq("form", form.key)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if (countError) {
    console.error(`[forms] couldn't count ${form.key}: ${countError.message}`);
    return failed();
  }
  if ((count ?? 0) >= HOURLY_LIMIT) {
    return NextResponse.json(
      { error: "This form is very busy. Try again in an hour, or email support@uclvolunteering.org" },
      { status: 429 },
    );
  }

  const senderKey = formSenderKey(form, request.headers, member?.id ?? null);
  if (senderKey) {
    const { data: allowed, error: throttleError } = await db.rpc("take_form_slot", {
      p_sender: senderKey,
      p_limit: SENDER_HOURLY_LIMIT,
    });
    if (throttleError) {
      console.error(`[forms] couldn't throttle ${form.key}: ${throttleError.message}`);
      return failed();
    }
    if (allowed !== true) {
      return NextResponse.json(
        { error: "You've sent a lot of these. Try again in an hour, or email support@uclvolunteering.org" },
        { status: 429 },
      );
    }
  }

  const { error: dbError } = await db
    .from("form_submissions")
    .insert({ form: form.key, member_id: member?.id ?? null, answers: parsed.value });
  if (dbError) {
    console.error(`[forms] couldn't save ${form.key}: ${dbError.message}`);
    return failed();
  }
  return NextResponse.json({ ok: true });
}
