begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

insert into auth.users(id) values
  ('e4120000-0000-4000-8000-000000000001'),
  ('e4120000-0000-4000-8000-000000000002'),
  ('e4120000-0000-4000-8000-000000000003');
insert into group_recruitments(id, organizer_id, kind, category, title, description, starts_at, format, venue, fee_krw, capacity, party_name)
values ('e4120000-0000-4000-8000-000000000010','e4120000-0000-4000-8000-000000000001','match','sports','Schedule test','test',now()+interval '1 day','offline','Campus A',0,5,'Host');
insert into group_applications(id,group_id,applicant_id,party_size,party_name,message,status)
values
 ('e4120000-0000-4000-8000-000000000021','e4120000-0000-4000-8000-000000000010','e4120000-0000-4000-8000-000000000002',2,'Away','','approved'),
 ('e4120000-0000-4000-8000-000000000022','e4120000-0000-4000-8000-000000000010','e4120000-0000-4000-8000-000000000003',1,'Other','','pending');

set local role authenticated;
set local request.jwt.claim.sub='e4120000-0000-4000-8000-000000000002';
select lives_ok($$select propose_group_match_schedule('e4120000-0000-4000-8000-000000000021',now()+interval '2 days','Campus B','suggestion')$$,'approved rival can propose');
select set_config('groups.test.proposal',(select id::text from group_match_schedule_proposals where application_id='e4120000-0000-4000-8000-000000000021' and status='pending'),true);
select throws_ok($$select decide_group_match_schedule(current_setting('groups.test.proposal')::uuid,'accepted')$$,'42501',null,'proposer cannot self-approve');
select throws_ok($$select propose_group_match_schedule('e4120000-0000-4000-8000-000000000021',now()+interval '3 days','Campus C','')$$,'23505',null,'at most one pending proposal');
select is((select venue from group_recruitments where id='e4120000-0000-4000-8000-000000000010'),'Campus A','proposal alone leaves actual venue unchanged');
set local request.jwt.claim.sub='e4120000-0000-4000-8000-000000000003';
select is_empty($$select id from group_match_schedule_proposals where id=current_setting('groups.test.proposal')::uuid$$,'other applicants cannot see the proposal');
select throws_ok($$select decide_group_match_schedule(current_setting('groups.test.proposal')::uuid,'accepted')$$,'P0002',null,'other applicants cannot accept the proposal');
select throws_ok($$select propose_group_match_schedule('e4120000-0000-4000-8000-000000000022',now()+interval '3 days','Campus C','')$$,'22023',null,'pending opponent cannot propose');

set local request.jwt.claim.sub='e4120000-0000-4000-8000-000000000001';
select is((select count(*) from group_notifications where group_id='e4120000-0000-4000-8000-000000000010' and kind='schedule_proposed'),1::bigint,'host got a private proposal notification');
select is(decide_group_match_schedule(current_setting('groups.test.proposal')::uuid,'accepted'),'accepted','counterparty can accept');
select results_eq(
  $$select starts_at,venue from group_recruitments where id='e4120000-0000-4000-8000-000000000010'$$,
  $$select now()+interval '2 days','Campus B'::text$$,'acceptance updates time and venue atomically');
select throws_ok($$select decide_group_match_schedule(current_setting('groups.test.proposal')::uuid,'accepted')$$,'P0002',null,'a resolved proposal is never applied twice');
select lives_ok($$select propose_group_match_schedule('e4120000-0000-4000-8000-000000000021',now()+interval '3 days','Campus C','')$$,'host may also propose');
select set_config('groups.test.second',(select id::text from group_match_schedule_proposals where application_id='e4120000-0000-4000-8000-000000000021' and status='pending'),true);
select lives_ok($$select save_group_recruitment('Schedule test','test','sports',now()+interval '4 days','offline','Campus D',0,5,'match',false,'Host','e4120000-0000-4000-8000-000000000010')$$,'host independently changed the schedule');
set local request.jwt.claim.sub='e4120000-0000-4000-8000-000000000002';
select is(decide_group_match_schedule(current_setting('groups.test.second')::uuid,'accepted'),'superseded','stale offer cannot overwrite a new schedule');
select is((select venue from group_recruitments where id='e4120000-0000-4000-8000-000000000010'),'Campus D','independent edit kept');
select lives_ok($$select propose_group_match_schedule('e4120000-0000-4000-8000-000000000021',now()+interval '5 days','Campus E','')$$,'new proposal allowed after stale one');
select is(decide_group_match_schedule((select id from group_match_schedule_proposals where application_id='e4120000-0000-4000-8000-000000000021' and status='pending'),'withdrawn'),'withdrawn','proposer can withdraw');
set local request.jwt.claim.sub='e4120000-0000-4000-8000-000000000001';
select lives_ok($$select change_group_application('e4120000-0000-4000-8000-000000000010','e4120000-0000-4000-8000-000000000022','approved')$$,'second team may join a regular match');
select throws_ok($$select propose_group_match_schedule('e4120000-0000-4000-8000-000000000021',now()+interval '6 days','Campus F','')$$,'22023',null,'bilateral agreement cannot change schedule of other approved teams');

select * from finish();
rollback;
