create table public.group_category_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_slug text not null references public.group_categories(slug) on delete restrict,
  created_at timestamptz not null default statement_timestamp(),
  unique(user_id, category_slug)
);
create index on public.group_category_subscriptions(category_slug, user_id);
alter table public.group_category_subscriptions enable row level security;
revoke all on public.group_category_subscriptions from public, anon, authenticated;
grant select on public.group_category_subscriptions to authenticated;
create policy group_category_subscriptions_owner on public.group_category_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

alter table public.group_notifications drop constraint group_notifications_kind_check;
alter table public.group_notifications add constraint group_notifications_kind_check check (kind in (
  'application_received','approved','rejected','removed','withdrawn',
  'schedule_changed','closed','canceled','reopened','match_result',
  'schedule_proposed','schedule_accepted','schedule_declined','schedule_withdrawn','category_new'
));

create function public.set_group_category_subscription(p_slug text, p_subscribed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then raise exception using errcode = '42501', message = 'login required'; end if;
  if p_subscribed is null then raise exception using errcode = '22023', message = 'subscription state required'; end if;
  if p_subscribed then
    perform 1 from public.group_categories where slug = p_slug and active for share;
    if not found then raise exception using errcode = '22023', message = 'active group category required'; end if;
    insert into public.group_category_subscriptions(user_id, category_slug) values (actor, p_slug)
      on conflict (user_id, category_slug) do nothing;
  else
    delete from public.group_category_subscriptions where user_id = actor and category_slug = p_slug;
  end if;
end
$$;
revoke all on function public.set_group_category_subscription(text,boolean) from public, anon, authenticated;
grant execute on function public.set_group_category_subscription(text,boolean) to authenticated;

create function core_private.notify_group_category_subscribers()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- The weekly creation RPC assigns the series number after each insertion.
  -- Reading the final row at commit means a series sends only one alert.
  insert into public.group_notifications(recipient_id, group_id, kind)
  select s.user_id, g.id, 'category_new'
  from public.group_recruitments g
  join public.group_categories c on c.slug = g.category and c.active
  join public.group_category_subscriptions s on s.category_slug = g.category
  where g.id = new.id and g.status = 'open' and g.starts_at > statement_timestamp()
    and (g.occurrence is null or g.occurrence = 1)
    and s.user_id <> g.organizer_id and (
      g.university_id is null or exists (
        select 1 from public.university_verifications v
        where v.user_id = s.user_id and v.university_id = g.university_id
          and v.expires_at > statement_timestamp()
      )
    );
  return null;
end
$$;
revoke all on function core_private.notify_group_category_subscribers() from public, anon, authenticated;
create constraint trigger group_category_subscriber_notification
  after insert on public.group_recruitments deferrable initially deferred
  for each row execute function core_private.notify_group_category_subscribers();
