-- What people send through the society's forms (/forms), read on the portal's
-- Responses page. Questions are defined in src/lib/forms.ts and checked there;
-- `answers` is keyed by field, so changing a question needs no migration.
--
-- member_id is set only for forms that take a sign-in (committee
-- applications). Feedback and welfare concerns are sent without saying who
-- sent them, even by someone who happens to be signed in.

create table public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form text not null check (form in ('committee', 'partnership', 'feedback', 'welfare')),
  member_id uuid references public.members(id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  handled_at timestamptz,
  handled_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);

create index form_submissions_form_idx on public.form_submissions (form, created_at desc);

alter table public.form_submissions enable row level security;

revoke all on public.form_submissions from anon, authenticated;
