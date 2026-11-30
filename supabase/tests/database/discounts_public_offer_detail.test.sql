begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local timezone = 'America/Los_Angeles';
select plan(7);

insert into auth.users(id) values ('be920000-0000-4000-8000-000000000010');
insert into businesses(id, name, branch_name, address, source_url)
values ('be920000-0000-4000-8000-000000000011', '상세 검증 매장', '안암점',
  '서울 성북구 안암동', 'https://example.test/store');

with clock as (select (now() at time zone 'Asia/Seoul')::date as today)
insert into discount_reports(id, reporter_id, store_name, details, source_url,
  status, starts_on, ends_on, reviewed_at, rejection_reason, withdrawn_at,
  available_weekdays, business_id)
select v.id::uuid, 'be920000-0000-4000-8000-000000000010', v.name, '학생 할인',
  'https://example.test/benefit', v.status::discount_report_status,
  today + v.start_day, today + v.end_day,
  case when v.status <> 'pending' then now() end,
  case when v.status = 'rejected' then '검수 반려' end,
  case when v.withdrawn then now() end,
  array[1,3], 'be920000-0000-4000-8000-000000000011'
from clock cross join (values
 ('be920000-0000-4000-8000-000000000001', '공개 혜택',   'approved', -1,  0, false),
 ('be920000-0000-4000-8000-000000000002', '예정 혜택',   'approved',  1,  7, false),
 ('be920000-0000-4000-8000-000000000003', '만료 혜택',   'approved', -5, -1, false),
 ('be920000-0000-4000-8000-000000000004', '공개 중단',   'approved', -1,  7, true),
 ('be920000-0000-4000-8000-000000000005', '대기 제보',   'pending',  -1,  7, false),
 ('be920000-0000-4000-8000-000000000006', '반려 제보',   'rejected', -1,  7, false)
) v(id, name, status, start_day, end_day, withdrawn);

set local role anon;
select results_eq(
  $$select store_name, branch_name, available_weekdays
    from get_public_discount_offer('be920000-0000-4000-8000-000000000001')$$,
  $$values ('공개 혜택'::text, '안암점'::text, array[1,3])$$,
  'anonymous user sees a published offer through its last Seoul date');
select is(
  (select store_name from get_public_discount_offer('be920000-0000-4000-8000-000000000002')),
  '예정 혜택', 'published future offers are visible before their start');
select is_empty($$select * from get_public_discount_offer('be920000-0000-4000-8000-000000000003')$$, 'expired offers are hidden');
select is_empty($$select * from get_public_discount_offer('be920000-0000-4000-8000-000000000004')$$, 'withdrawn offers are hidden');
select is_empty($$select * from get_public_discount_offer('be920000-0000-4000-8000-000000000005')$$, 'pending reports are private');
select is_empty($$select * from get_public_discount_offer('be920000-0000-4000-8000-000000000006')$$, 'rejected reports are private');
select is_empty($$select * from get_public_discount_offer('be920000-0000-4000-8000-000000000099')$$, 'unknown IDs are indistinguishable from private offers');
select * from finish();
rollback;
