create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100 and title ~ '[^[:space:]]'),
  body text not null check (char_length(body) between 1 and 3000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);

create table core_private.community_moderation_log (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null,
  moderator_id uuid references public.profiles(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 500 and reason ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);

create index on public.community_posts(created_at desc, id desc) where hidden_at is null;
create index on public.community_posts(author_id);
create index on public.community_comments(post_id, created_at, id);
create index on public.community_comments(author_id);

alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table core_private.community_moderation_log enable row level security;

revoke all on public.community_posts, public.community_comments, core_private.community_moderation_log
  from public, anon, authenticated;
grant select, delete on public.community_posts, public.community_comments to authenticated;
grant insert (title, body), update (title, body) on public.community_posts to authenticated;
grant insert (post_id, body) on public.community_comments to authenticated;

create policy community_posts_read on public.community_posts for select to authenticated
  using (hidden_at is null);
create policy community_posts_write on public.community_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and hidden_at is null);
create policy community_posts_edit on public.community_posts for update to authenticated
  using (author_id = (select auth.uid()) and hidden_at is null)
  with check (author_id = (select auth.uid()) and hidden_at is null);
create policy community_posts_delete on public.community_posts for delete to authenticated
  using (author_id = (select auth.uid()));

create policy community_comments_read on public.community_comments for select to authenticated
  using (exists (select 1 from public.community_posts p where p.id = post_id and p.hidden_at is null));
create policy community_comments_write on public.community_comments for insert to authenticated
  with check (
    author_id = (select auth.uid()) and
    exists (select 1 from public.community_posts p where p.id = post_id and p.hidden_at is null)
  );
create policy community_comments_delete on public.community_comments for delete to authenticated
  using (author_id = (select auth.uid()));

create function public.hide_community_post(p_post_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  reason text := regexp_replace(coalesce(p_reason, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if not (public.has_my_role('admin') or public.has_my_role('super_admin')) then
    raise exception using errcode = '42501', message = 'administrator required';
  end if;
  if char_length(reason) not between 1 and 500 then
    raise exception using errcode = '22023', message = 'reason required';
  end if;
  update public.community_posts set hidden_at = statement_timestamp()
    where id = p_post_id and hidden_at is null;
  if not found then
    raise exception using errcode = 'P0002', message = 'post unavailable';
  end if;
  insert into core_private.community_moderation_log(post_id, moderator_id, reason)
    values (p_post_id, auth.uid(), reason);
end
$$;

revoke all on function public.hide_community_post(uuid, text) from public, anon, authenticated;
grant execute on function public.hide_community_post(uuid, text) to authenticated;
