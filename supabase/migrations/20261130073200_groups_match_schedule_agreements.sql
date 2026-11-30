create table public.group_match_schedule_proposals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_recruitments(id) on delete cascade,
  application_id uuid not null references public.group_applications(id) on delete cascade,
  proposer_id uuid not null references public.profiles(id) on delete cascade,
  previous_starts_at timestamptz not null,
  previous_venue text not null,
  proposed_starts_at timestamptz not null,
  proposed_venue text not null
    check (char_length(proposed_venue) between 1 and 160 and proposed_venue ~ '[^[:space:]]'),
  note text not null check (char_length(note) <= 500),
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','withdrawn','superseded')),
  created_at timestamptz not null default statement_timestamp(),
  resolved_at timestamptz,
  check ((status = 'pending') = (resolved_at is null))
);
create unique index group_one_pending_schedule
  on public.group_match_schedule_proposals(group_id) where status = 'pending';
create index on public.group_match_schedule_proposals(application_id, created_at desc, id desc);
create index on public.group_match_schedule_proposals(group_id);
create index on public.group_match_schedule_proposals(proposer_id);

alter table public.group_match_schedule_proposals enable row level security;
revoke all on public.group_match_schedule_proposals from public, anon, authenticated;
grant select on public.group_match_schedule_proposals to authenticated;
create policy group_schedule_proposal_participants on public.group_match_schedule_proposals
  for select to authenticated using (exists (
    select 1 from public.group_applications a
    join public.group_recruitments g on g.id = a.group_id
    where a.id = group_match_schedule_proposals.application_id and g.id = group_match_schedule_proposals.group_id
      and (a.applicant_id = (select auth.uid()) or g.organizer_id = (select auth.uid()))
  ));

alter table public.group_notifications drop constraint group_notifications_kind_check;
alter table public.group_notifications add constraint group_notifications_kind_check check (kind in (
  'application_received','approved','rejected','removed','withdrawn',
  'schedule_changed','closed','canceled','reopened','match_result',
  'schedule_proposed','schedule_accepted','schedule_declined','schedule_withdrawn'
));

create function public.propose_group_match_schedule(
  p_application_id uuid, p_starts_at timestamptz, p_venue text, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  recruitment public.group_recruitments%rowtype;
  application public.group_applications%rowtype;
  target uuid;
  result uuid;
  venue text := btrim(p_venue);
begin
  if actor is null then raise exception using errcode = '42501', message = 'login required'; end if;
  select g.* into recruitment from public.group_recruitments g
    join public.group_applications a on a.group_id = g.id
    where a.id = p_application_id and (
      g.organizer_id = actor or (a.applicant_id = actor and
        (g.university_id is null or g.university_id = public.my_verified_university()))
    ) for update of g;
  if not found then raise exception using errcode = 'P0002', message = 'match unavailable'; end if;
  select * into application from public.group_applications where id = p_application_id for update;
  if not found or recruitment.kind <> 'match' or recruitment.status = 'canceled'
     or recruitment.starts_at <= statement_timestamp() or application.status <> 'approved'
     or (select count(*) from public.group_applications where group_id = recruitment.id and status = 'approved') <> 1 then
    raise exception using errcode = '22023', message = 'one approved opponent required before the match';
  end if;
  if p_starts_at is null or p_starts_at <= statement_timestamp() or
     (p_starts_at, venue) is not distinct from (recruitment.starts_at, recruitment.venue) then
    raise exception using errcode = '22023', message = 'a different future schedule is required';
  end if;
  -- Retire proposals that refer to a previous opponent or a directly edited schedule.
  update public.group_match_schedule_proposals set status = 'superseded', resolved_at = statement_timestamp()
  where group_id = recruitment.id and status = 'pending' and (
    application_id <> p_application_id or proposed_starts_at <= statement_timestamp() or
    (previous_starts_at, previous_venue) is distinct from (recruitment.starts_at, recruitment.venue)
  );

  insert into public.group_match_schedule_proposals(
    group_id, application_id, proposer_id, previous_starts_at, previous_venue, proposed_starts_at, proposed_venue, note
  ) values (
    recruitment.id, application.id, actor, recruitment.starts_at, recruitment.venue,
    p_starts_at, venue, btrim(coalesce(p_note, ''))
  ) returning id into result;
  target := case when actor = recruitment.organizer_id then application.applicant_id else recruitment.organizer_id end;
  insert into public.group_notifications(recipient_id, group_id, kind)
    values (target, recruitment.id, 'schedule_proposed');
  return result;
end
$$;

create function public.decide_group_match_schedule(p_id uuid, p_decision text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  recruitment public.group_recruitments%rowtype;
  proposal public.group_match_schedule_proposals%rowtype;
  application public.group_applications%rowtype;
  target uuid;
begin
  if actor is null then raise exception using errcode = '42501', message = 'login required'; end if;
  select g.* into recruitment from public.group_recruitments g
    join public.group_match_schedule_proposals p on p.group_id = g.id
    join public.group_applications a on a.id = p.application_id and a.group_id = g.id
    where p.id = p_id and (g.organizer_id = actor or (a.applicant_id = actor and
      (g.university_id is null or g.university_id = public.my_verified_university())))
    for update of g;
  if not found then raise exception using errcode = 'P0002', message = 'proposal unavailable'; end if;
  select * into proposal from public.group_match_schedule_proposals where id = p_id for update;
  if not found or proposal.status <> 'pending' then
    raise exception using errcode = 'P0002', message = 'proposal unavailable';
  end if;
  select * into application from public.group_applications where id = proposal.application_id for update;
  if not found or p_decision is null or
     (proposal.proposer_id = actor and p_decision <> 'withdrawn') or
     (proposal.proposer_id <> actor and p_decision not in ('accepted','declined')) then
    raise exception using errcode = '42501', message = 'counterparty decision required';
  end if;
  if p_decision = 'accepted' and (
    recruitment.status = 'canceled' or recruitment.starts_at <= statement_timestamp()
    or proposal.proposed_starts_at <= statement_timestamp()
    or application.status <> 'approved'
    or (proposal.previous_starts_at, proposal.previous_venue) is distinct from (recruitment.starts_at, recruitment.venue)
    or (select count(*) from public.group_applications where group_id = recruitment.id and status = 'approved') <> 1
    or (recruitment.university_id is not null and not exists (
      select 1 from public.university_verifications v where v.user_id = application.applicant_id
        and v.university_id = recruitment.university_id and v.expires_at > statement_timestamp()
    ))
  ) then
    update public.group_match_schedule_proposals
      set status = 'superseded', resolved_at = statement_timestamp() where id = p_id;
    return 'superseded';
  end if;
  update public.group_match_schedule_proposals
    set status = p_decision, resolved_at = statement_timestamp() where id = p_id;
  if p_decision = 'accepted' then
    update public.group_recruitments
      set starts_at = proposal.proposed_starts_at, venue = proposal.proposed_venue, updated_at = statement_timestamp()
      where id = recruitment.id;
    -- Away representatives already receive the existing schedule_changed event.
    if proposal.proposer_id = recruitment.organizer_id then
      insert into public.group_notifications(recipient_id, group_id, kind)
        values (proposal.proposer_id, recruitment.id, 'schedule_accepted');
    end if;
  else
    target := case when actor = recruitment.organizer_id then application.applicant_id else recruitment.organizer_id end;
    insert into public.group_notifications(recipient_id, group_id, kind)
      values (target, recruitment.id, 'schedule_' || p_decision);
  end if;
  return p_decision;
end
$$;

revoke all on function public.propose_group_match_schedule(uuid,timestamptz,text,text),
  public.decide_group_match_schedule(uuid,text) from public, anon, authenticated;
grant execute on function public.propose_group_match_schedule(uuid,timestamptz,text,text),
  public.decide_group_match_schedule(uuid,text) to authenticated;
