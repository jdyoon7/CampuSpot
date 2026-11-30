create table public.group_recruitments (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  university_id uuid references public.universities(id) on delete restrict,
  kind text not null check (kind in ('meetup','match')),
  category text not null check (category in ('sports','gaming','hobby','social','other')),
  title text not null check (char_length(btrim(title)) between 1 and 100 and title ~ '[^[:space:]]'),
  description text not null check (char_length(description) between 1 and 2000 and description ~ '[^[:space:]]'),
  starts_at timestamptz not null,
  format text not null check (format in ('online','offline')),
  venue text not null check (char_length(venue) between 1 and 160 and venue ~ '[^[:space:]]'),
  party_name text check (char_length(party_name) between 1 and 100 and party_name ~ '[^[:space:]]'),
  fee_krw integer not null check (fee_krw between 0 and 10000000),
  capacity integer not null check (capacity between 1 and 200),
  approved_seats integer not null default 0 check (approved_seats between 0 and capacity),
  remaining_seats integer generated always as (capacity - approved_seats) stored,
  status text not null default 'open' check (status in ('open','closed','canceled')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  check (kind <> 'match' or party_name is not null)
);
create index on public.group_recruitments(starts_at, id);
create index on public.group_recruitments(kind, starts_at, id) where status = 'open' and remaining_seats > 0;
create index on public.group_recruitments(organizer_id, created_at desc);
create index on public.group_recruitments(university_id) where university_id is not null;

create table public.group_applications (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_recruitments(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  party_size integer not null check (party_size between 1 and 200),
  party_name text check (char_length(party_name) between 1 and 100 and party_name ~ '[^[:space:]]'),
  message text not null check (char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn','removed')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique (group_id, applicant_id)
);
create index on public.group_applications(applicant_id, updated_at desc);
create index on public.group_applications(group_id, created_at, id);

alter table public.group_recruitments enable row level security;
alter table public.group_applications enable row level security;
revoke all on public.group_recruitments, public.group_applications from public, anon, authenticated;
grant select on public.group_recruitments to anon, authenticated;
grant select on public.group_applications to authenticated;
create policy group_guest_list on public.group_recruitments for select to anon
  using (university_id is null);
create policy group_member_list on public.group_recruitments for select to authenticated
  using (
    university_id is null or organizer_id = (select auth.uid()) or
    university_id = (select public.my_verified_university())
  );
create policy group_application_parties on public.group_applications for select to authenticated
  using (
    applicant_id = (select auth.uid()) or exists (
      select 1 from public.group_recruitments g
      where g.id = group_id and g.organizer_id = (select auth.uid())
    )
  );

-- The host and applicants serialize decisions by locking the recruitment first.
-- The trigger also releases seats when an applicant deletes their account.
create function core_private.update_group_approved_seats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  delta integer := 0;
begin
  if tg_op <> 'INSERT' and old.status = 'approved' then
    delta := delta - old.party_size;
  end if;
  if tg_op <> 'DELETE' and new.status = 'approved' then
    delta := delta + new.party_size;
  end if;
  if delta <> 0 then
    target := case when tg_op = 'DELETE' then old.group_id else new.group_id end;
    update public.group_recruitments set approved_seats = approved_seats + delta
      where id = target;
  end if;
  return null;
end
$$;
revoke all on function core_private.update_group_approved_seats() from public, anon, authenticated;
create trigger group_application_seats
  after insert or update or delete on public.group_applications
  for each row execute function core_private.update_group_approved_seats();

create function public.save_group_recruitment(
  p_title text, p_description text, p_category text, p_starts_at timestamptz,
  p_format text, p_venue text, p_fee_krw integer, p_capacity integer,
  p_kind text, p_school_only boolean, p_party_name text, p_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  school uuid;
  saved uuid;
  current_group public.group_recruitments%rowtype;
begin
  if actor is null then raise exception using errcode = '42501', message = 'login required'; end if;
  if p_starts_at is null or p_starts_at <= statement_timestamp() then
    raise exception using errcode = '22023', message = 'future start required';
  end if;
  if p_school_only then
    school := public.my_verified_university();
    if school is null then raise exception using errcode = '42501', message = 'verified school required'; end if;
  end if;
  if p_id is null then
    insert into public.group_recruitments(
      organizer_id, university_id, kind, category, title, description,
      starts_at, format, venue, fee_krw, capacity, party_name
    ) values (
      actor, school, p_kind, p_category, btrim(p_title), btrim(p_description),
      p_starts_at, p_format, btrim(p_venue), p_fee_krw, p_capacity, nullif(btrim(p_party_name), '')
    ) returning id into saved;
    return saved;
  end if;
  select * into current_group from public.group_recruitments
    where id = p_id and organizer_id = actor for update;
  if not found then raise exception using errcode = 'P0002', message = 'recruitment unavailable'; end if;
  if current_group.status = 'canceled' or current_group.starts_at <= statement_timestamp() or
     p_kind is distinct from current_group.kind or school is distinct from current_group.university_id or
     p_capacity < current_group.approved_seats then
    raise exception using errcode = '22023', message = 'invalid recruitment change';
  end if;
  update public.group_recruitments set
    category = p_category, title = btrim(p_title), description = btrim(p_description),
    starts_at = p_starts_at, format = p_format, venue = btrim(p_venue),
    fee_krw = p_fee_krw, capacity = p_capacity, party_name = nullif(btrim(p_party_name), ''),
    updated_at = statement_timestamp()
  where id = p_id;
  return p_id;
end
$$;

create function public.set_group_recruitment_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('open','closed','canceled') then
    raise exception using errcode = '22023', message = 'invalid recruitment status';
  end if;
  update public.group_recruitments set status = p_status, updated_at = statement_timestamp()
  where id = p_id and organizer_id = auth.uid() and status <> 'canceled'
    and starts_at > statement_timestamp();
  if not found then raise exception using errcode = 'P0002', message = 'recruitment unavailable'; end if;
end
$$;

create function public.apply_to_group(p_id uuid, p_party_size integer, p_party_name text, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  recruitment public.group_recruitments%rowtype;
  team_name text := nullif(btrim(p_party_name), '');
begin
  if actor is null then raise exception using errcode = '42501', message = 'login required'; end if;
  select * into recruitment from public.group_recruitments where id = p_id for update;
  if not found or (recruitment.university_id is not null and
     recruitment.university_id is distinct from public.my_verified_university()) then
    raise exception using errcode = 'P0002', message = 'recruitment unavailable';
  end if;
  if recruitment.organizer_id = actor or recruitment.status <> 'open' or
     recruitment.starts_at <= statement_timestamp() or p_party_size is null or
     p_party_size < 1 or p_party_size > recruitment.capacity - recruitment.approved_seats or
     ((recruitment.kind = 'match' or p_party_size > 1) and team_name is null) then
    raise exception using errcode = '22023', message = 'invalid application';
  end if;
  insert into public.group_applications(group_id, applicant_id, party_size, party_name, message)
    values (p_id, actor, p_party_size, team_name, btrim(coalesce(p_message, '')))
  on conflict (group_id, applicant_id) do update
    set party_size = excluded.party_size, party_name = excluded.party_name,
      message = excluded.message, status = 'pending', updated_at = statement_timestamp()
    where group_applications.status = 'withdrawn';
  if not found then raise exception using errcode = '23505', message = 'application exists'; end if;
end
$$;

create function public.change_group_application(p_group_id uuid, p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  recruitment public.group_recruitments%rowtype;
  application public.group_applications%rowtype;
begin
  if actor is null then raise exception using errcode = '42501', message = 'login required'; end if;
  select * into recruitment from public.group_recruitments where id = p_group_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'application unavailable'; end if;
  select * into application from public.group_applications where id = p_id and group_id = p_group_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'application unavailable'; end if;
  if actor is distinct from application.applicant_id and actor is distinct from recruitment.organizer_id then
    raise exception using errcode = 'P0002', message = 'application unavailable';
  end if;
  if recruitment.starts_at <= statement_timestamp() or recruitment.status = 'canceled' or
     p_status is null or not (
       (actor = application.applicant_id and p_status = 'withdrawn' and application.status in ('pending','approved')) or
       (actor = recruitment.organizer_id and (
          (p_status = 'rejected' and application.status = 'pending') or
          (p_status = 'approved' and application.status = 'pending' and recruitment.status = 'open'
             and application.party_size <= recruitment.capacity - recruitment.approved_seats
             and (recruitment.university_id is null or exists (
               select 1 from public.university_verifications v
               where v.user_id = application.applicant_id and v.university_id = recruitment.university_id
                 and v.expires_at > statement_timestamp()
             ))) or
          (p_status = 'removed' and application.status = 'approved')
       ))
     ) then
    raise exception using errcode = '22023', message = 'invalid application transition';
  end if;
  update public.group_applications set status = p_status, updated_at = statement_timestamp() where id = p_id;
end
$$;

revoke all on function public.save_group_recruitment(text,text,text,timestamptz,text,text,integer,integer,text,boolean,text,uuid),
  public.set_group_recruitment_status(uuid,text), public.apply_to_group(uuid,integer,text,text),
  public.change_group_application(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.save_group_recruitment(text,text,text,timestamptz,text,text,integer,integer,text,boolean,text,uuid),
  public.set_group_recruitment_status(uuid,text), public.apply_to_group(uuid,integer,text,text),
  public.change_group_application(uuid,uuid,text) to authenticated;
