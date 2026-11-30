alter table public.group_recruitments
  add column series_id uuid,
  add column occurrence integer,
  add constraint group_series_pair check (
    (series_id is null and occurrence is null) or
    (series_id is not null and occurrence is not null and occurrence between 1 and 8 and kind = 'meetup')
  );
create unique index group_series_occurrence on public.group_recruitments(series_id, occurrence) where series_id is not null;

create function public.create_weekly_group_series(
  p_title text, p_description text, p_category text, p_starts_at timestamptz,
  p_format text, p_venue text, p_fee_krw integer, p_capacity integer,
  p_school_only boolean, p_party_name text, p_occurrences integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  first_id uuid;
  child_id uuid;
  series uuid := gen_random_uuid();
  occurrence_number integer;
begin
  if p_occurrences is null or p_occurrences not between 2 and 8 then
    raise exception using errcode = '22023', message = 'invalid series length';
  end if;
  for occurrence_number in 1..p_occurrences loop
    child_id := public.save_group_recruitment(
      p_title, p_description, p_category,
      p_starts_at + make_interval(hours => (occurrence_number - 1) * 168),
      p_format, p_venue, p_fee_krw, p_capacity, 'meetup', p_school_only, p_party_name
    );
    update public.group_recruitments set series_id = series, occurrence = occurrence_number where id = child_id;
    if occurrence_number = 1 then first_id := child_id; end if;
  end loop;
  return first_id;
end
$$;

create table public.group_match_results (
  application_id uuid primary key references public.group_applications(id) on delete cascade,
  host_score integer not null check (host_score between 0 and 999),
  away_score integer not null check (away_score between 0 and 999),
  note text not null check (char_length(note) <= 500),
  created_at timestamptz not null default statement_timestamp()
);
create table public.group_match_reviews (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.group_match_results(application_id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  side text not null check (side in ('host','away')),
  rating integer not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 1 and 500 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default statement_timestamp(),
  unique (application_id, side)
);
create index on public.group_match_reviews(author_id);

create table public.group_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.group_recruitments(id) on delete cascade,
  kind text not null check (kind in (
    'application_received','approved','rejected','removed','withdrawn',
    'schedule_changed','closed','canceled','reopened','match_result'
  )),
  read_at timestamptz,
  created_at timestamptz not null default statement_timestamp()
);
create index on public.group_notifications(recipient_id, created_at desc, id desc);
create index on public.group_notifications(group_id);
create index on public.group_notifications(recipient_id) where read_at is null;

alter table public.group_match_results enable row level security;
alter table public.group_match_reviews enable row level security;
alter table public.group_notifications enable row level security;
revoke all on public.group_match_results, public.group_match_reviews, public.group_notifications from public, anon, authenticated;
grant select on public.group_match_results, public.group_match_reviews, public.group_notifications to authenticated;
create policy match_result_participants on public.group_match_results for select to authenticated
  using (exists (
    select 1 from public.group_applications a
    join public.group_recruitments g on g.id = a.group_id
    where a.id = group_match_results.application_id and (g.organizer_id = (select auth.uid()) or a.applicant_id = (select auth.uid()))
  ));
create policy match_reviews_participants on public.group_match_reviews for select to authenticated
  using (exists (select 1 from public.group_match_results r where r.application_id = group_match_reviews.application_id));
create policy group_notifications_owner on public.group_notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create function core_private.notify_group_application() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  action text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  if new.status in ('pending','withdrawn') then
    select organizer_id into target from public.group_recruitments where id = new.group_id;
    action := case when new.status = 'pending' then 'application_received' else 'withdrawn' end;
  else
    target := new.applicant_id;
    action := new.status;
  end if;
  insert into public.group_notifications(recipient_id, group_id, kind) values (target, new.group_id, action);
  return new;
end
$$;
revoke all on function core_private.notify_group_application() from public, anon, authenticated;
create trigger group_application_notification after insert or update of status on public.group_applications
  for each row execute function core_private.notify_group_application();

create function core_private.notify_group_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  action text;
begin
  if new.status is distinct from old.status then
    action := case when new.status = 'open' then 'reopened' else new.status end;
  elsif (new.starts_at, new.venue, new.format) is distinct from (old.starts_at, old.venue, old.format) then
    action := 'schedule_changed';
  else
    return new;
  end if;
  insert into public.group_notifications(recipient_id, group_id, kind)
  select a.applicant_id, new.id, action from public.group_applications a
    where a.group_id = new.id and a.status in ('pending','approved');
  return new;
end
$$;
revoke all on function core_private.notify_group_change() from public, anon, authenticated;
create trigger group_schedule_notification after update of status, starts_at, venue, format on public.group_recruitments
  for each row execute function core_private.notify_group_change();

create function public.record_group_match_result(
  p_application_id uuid, p_host_score integer, p_away_score integer, p_note text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target record;
begin
  select a.applicant_id, g.id as group_id into target
  from public.group_applications a
  join public.group_recruitments g on g.id = a.group_id
  where a.id = p_application_id and a.status = 'approved' and g.organizer_id = auth.uid()
    and g.kind = 'match' and g.status <> 'canceled' and g.starts_at <= statement_timestamp();
  if not found then raise exception using errcode = 'P0002', message = 'match unavailable'; end if;
  insert into public.group_match_results(application_id, host_score, away_score, note)
    values (p_application_id, p_host_score, p_away_score, btrim(coalesce(p_note,'')));
  insert into public.group_notifications(recipient_id, group_id, kind)
    values (target.applicant_id, target.group_id, 'match_result');
end
$$;

create function public.review_group_match(p_application_id uuid, p_rating integer, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  author_side text;
begin
  select case when g.organizer_id = actor then 'host' else 'away' end into author_side
  from public.group_match_results r
  join public.group_applications a on a.id = r.application_id
  join public.group_recruitments g on g.id = a.group_id
  where r.application_id = p_application_id and (
    g.organizer_id = actor or (a.applicant_id = actor and (
      g.university_id is null or g.university_id = public.my_verified_university()
    ))
  );
  if not found then raise exception using errcode = 'P0002', message = 'match unavailable'; end if;
  insert into public.group_match_reviews(application_id, author_id, side, rating, body)
    values (p_application_id, actor, author_side, p_rating, btrim(p_body));
end
$$;

create function public.read_group_notification(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.group_notifications set read_at = statement_timestamp()
  where id = p_id and recipient_id = auth.uid() and read_at is null
$$;

revoke all on function
  public.create_weekly_group_series(text,text,text,timestamptz,text,text,integer,integer,boolean,text,integer),
  public.record_group_match_result(uuid,integer,integer,text), public.review_group_match(uuid,integer,text),
  public.read_group_notification(uuid)
from public, anon, authenticated;
grant execute on function
  public.create_weekly_group_series(text,text,text,timestamptz,text,text,integer,integer,boolean,text,integer),
  public.record_group_match_result(uuid,integer,integer,text), public.review_group_match(uuid,integer,text),
  public.read_group_notification(uuid)
to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'group_notifications'
  ) then
    alter publication supabase_realtime add table public.group_notifications;
  end if;
end
$$;
