create function public.get_public_discount_offer(p_offer_id uuid)
returns table (
  id uuid, store_name text, details text, source_url text,
  starts_on date, ends_on date, verified_at timestamptz,
  available_weekdays integer[], business_id uuid, branch_name text
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.store_name, r.details, r.source_url,
         r.starts_on, r.ends_on, coalesce(r.reviewed_at, r.updated_at),
         r.available_weekdays, b.id, b.branch_name
  from public.discount_reports r
  left join public.businesses b on b.id = r.business_id
  where r.id = p_offer_id
    and r.status = 'approved'
    and r.withdrawn_at is null
    and (r.ends_on is null or r.ends_on >= (now() at time zone 'Asia/Seoul')::date)
$$;

revoke all on function public.get_public_discount_offer(uuid) from public, anon, authenticated;
grant execute on function public.get_public_discount_offer(uuid) to anon, authenticated;
