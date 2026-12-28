import { NextResponse } from "next/server";
import { readJson } from "@/app/api/plan/http";
import { audit } from "@/lib/audit";
import { profileOf } from "@/lib/access";
import { readableForms } from "@/lib/forms";
import { requireApiCapability } from "@/lib/session";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

type Params = { params: Promise<{ id: string }> };

/**
 * The signed-in committee member and the response's id, limited to the forms
 * they may read: anything else is "Not found", as if it weren't there.
 */
async function open(params: Params["params"]) {
  const auth = await requireApiCapability("edit_plan");
  if (auth.error) return { error: auth.error };
  if (!isSupabaseConfigured()) return { error: NextResponse.json({ error: "Database not configured" }, { status: 503 }) };
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const forms = readableForms(profileOf(auth.member)).map((f) => f.key);
  return { id, forms, member: auth.member };
}

/** `{ handled }`: mark a response dealt with, or open it again. */
export async function PATCH(request: Request, { params }: Params) {
  const found = await open(params);
  if (found.error) return found.error;
  const { body, error } = await readJson(request);
  if (error) return error;
  const handled = (body as { handled?: unknown } | null)?.handled;
  if (typeof handled !== "boolean") return NextResponse.json({ error: "Say whether it's done" }, { status: 400 });

  const { data, error: dbError } = await getSupabaseAdmin()
    .from("form_submissions")
    .update({ handled_at: handled ? new Date().toISOString() : null, handled_by: handled ? found.member.id : null })
    .eq("id", found.id)
    .in("form", found.forms)
    .select("id");
  if (dbError) {
    console.error(`[forms] couldn't update ${found.id}: ${dbError.message}`);
    return NextResponse.json({ error: "Couldn't save that, try again" }, { status: 500 });
  }
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await audit(found.member.id, handled ? "form.handled" : "form.reopened", "form_submission", found.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Params) {
  const found = await open(params);
  if (found.error) return found.error;

  const { data, error } = await getSupabaseAdmin()
    .from("form_submissions")
    .delete()
    .eq("id", found.id)
    .in("form", found.forms)
    .select("id");
  if (error) {
    console.error(`[forms] couldn't delete ${found.id}: ${error.message}`);
    return NextResponse.json({ error: "Couldn't delete it, try again" }, { status: 500 });
  }
  if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await audit(found.member.id, "form.delete", "form_submission", found.id);
  return NextResponse.json({ ok: true });
}
