create table public.group_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9-]{1,39}$'),
  label text not null check (char_length(label) between 1 and 40 and label ~ '[^[:space:]]'),
  active boolean not null default true,
  updated_at timestamptz not null default statement_timestamp()
);
create unique index group_category_label_unique on public.group_categories(lower(label));

insert into public.group_categories(slug, label) values
  ('sports','스포츠'), ('gaming','게임'), ('hobby','취미'), ('social','친목'), ('other','기타'),
  ('football','축구'), ('futsal','풋살'), ('basketball','농구'), ('badminton','배드민턴'),
  ('tennis','테니스'), ('running','러닝'), ('bowling','볼링'), ('fitness','헬스'),
  ('lol','리그 오브 레전드'), ('valorant','발로란트'), ('overwatch','오버워치'),
  ('pubg','배틀그라운드'), ('fc-online','FC 온라인'),
  ('board-games','보드게임'), ('movies','영화'), ('food','맛집 탐방'), ('travel','여행'), ('music','음악');

alter table public.group_recruitments drop constraint group_recruitments_category_check;
alter table public.group_recruitments add constraint group_recruitments_category_fkey
  foreign key (category) references public.group_categories(slug) on delete restrict;
create index on public.group_recruitments(category, starts_at, id);

create table core_private.group_category_audit (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.group_categories(id) on delete restrict,
  moderator_id uuid references public.profiles(id) on delete set null,
  previous_label text,
  previous_active boolean,
  new_label text not null,
  new_active boolean not null,
  changed_at timestamptz not null default statement_timestamp()
);
create index on core_private.group_category_audit(category_id, changed_at desc);
create index on core_private.group_category_audit(moderator_id);

alter table public.group_categories enable row level security;
alter table core_private.group_category_audit enable row level security;
revoke all on public.group_categories, core_private.group_category_audit from public, anon, authenticated;
grant select on public.group_categories to anon, authenticated;
create policy group_categories_read on public.group_categories for select to anon, authenticated using (true);

create function core_private.check_active_group_category() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.category is not distinct from old.category then return new; end if;
  perform 1 from public.group_categories where slug = new.category and active for share;
  if not found then raise exception using errcode = '22023', message = 'active group category required'; end if;
  return new;
end
$$;
revoke all on function core_private.check_active_group_category() from public, anon, authenticated;
create trigger group_category_active_guard before insert or update of category on public.group_recruitments
  for each row execute function core_private.check_active_group_category();

create function public.save_group_category(p_slug text, p_label text, p_active boolean, p_expected_updated_at timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  old_row public.group_categories%rowtype;
  stored_id uuid;
  validated_label text := btrim(p_label);
begin
  if not (public.has_my_role('admin') or public.has_my_role('super_admin')) then
    raise exception using errcode = '42501', message = 'administrator required';
  end if;
  if p_expected_updated_at is null then
    insert into public.group_categories(slug, label, active)
      values (p_slug, validated_label, p_active) returning id into stored_id;
  else
    select * into old_row from public.group_categories where slug = p_slug for update;
    if not found or old_row.updated_at is distinct from p_expected_updated_at then
      raise exception using errcode = '40001', message = 'category changed; reload';
    end if;
    if (old_row.label, old_row.active) is not distinct from (validated_label, p_active) then
      return old_row.id;
    end if;
    update public.group_categories
      set label = validated_label, active = p_active, updated_at = clock_timestamp()
      where id = old_row.id returning id into stored_id;
  end if;
  insert into core_private.group_category_audit(category_id, moderator_id, previous_label, previous_active, new_label, new_active)
    values (stored_id, actor, old_row.label, old_row.active, validated_label, p_active);
  return stored_id;
end
$$;
revoke all on function public.save_group_category(text,text,boolean,timestamptz) from public, anon, authenticated;
grant execute on function public.save_group_category(text,text,boolean,timestamptz) to authenticated;
