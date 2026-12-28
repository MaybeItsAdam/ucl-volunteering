-- Per-sender hourly counter for /api/forms, keeping one spammer from hitting
-- the form's shared ceiling. Stores only a keyed hash and the UTC clock hour:
-- no raw IP, no form name, no finer timestamp and no link to form_submissions.

create table public.form_throttle (
  sender text not null,
  window_start timestamptz not null,
  hits int not null,
  primary key (sender, window_start)
);

create index form_throttle_window_idx on public.form_throttle (window_start);

alter table public.form_throttle enable row level security;

revoke all on public.form_throttle from anon, authenticated;

create or replace function public.take_form_slot(p_sender text, p_limit int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_window timestamptz := pg_catalog.date_trunc('hour', pg_catalog.now(), 'UTC');
  v_hits int;
begin
  delete from public.form_throttle where window_start < v_window;

  insert into public.form_throttle as ft (sender, window_start, hits)
  values (p_sender, v_window, 1)
  on conflict (sender, window_start)
  do update set hits = ft.hits + 1
  returning hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

revoke execute on function public.take_form_slot(text, int) from public, anon, authenticated;
grant execute on function public.take_form_slot(text, int) to service_role;
