begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(23);

insert into auth.users(id) values
 ('b2690000-0000-4000-8000-000000000001'),
 ('b2690000-0000-4000-8000-000000000002'),
 ('b2690000-0000-4000-8000-000000000003');
insert into group_recruitments(id, organizer_id, kind, category, title, description, starts_at, format, venue, fee_krw, capacity, party_name)
values
 ('b2690000-0000-4000-8000-000000000010','b2690000-0000-4000-8000-000000000001','match','sports','Completed test','test',now()-interval '2 days','offline','campus',0,5,'Home'),
 ('b2690000-0000-4000-8000-000000000011','b2690000-0000-4000-8000-000000000001','match','sports','Future test','test',now()+interval '2 days','offline','campus',0,5,'Home');
insert into group_applications(id,group_id,applicant_id,party_size,party_name,message,status)
values
 ('b2690000-0000-4000-8000-000000000021','b2690000-0000-4000-8000-000000000010','b2690000-0000-4000-8000-000000000002',2,'Away','','approved'),
 ('b2690000-0000-4000-8000-000000000022','b2690000-0000-4000-8000-000000000010','b2690000-0000-4000-8000-000000000003',1,'Other','','pending');

set local role authenticated;
set local request.jwt.claim.sub='b2690000-0000-4000-8000-000000000001';
select throws_ok($$select create_weekly_group_series('Test series','test','sports',now()+interval '1 day','offline','venue',0,3,false,'',9)$$,'22023',null,'recurrence limit enforced');
select lives_ok($$select create_weekly_group_series('Test series','test','sports',now()+interval '1 day','offline','venue',0,3,false,'',4)$$,'host can create four weekly events');
select is((select count(*) from group_recruitments where title='Test series' and series_id is not null),4::bigint,'one group per recurrence');
select is((select extract(epoch from max(starts_at)-min(starts_at)) from group_recruitments where title='Test series'),1814400::numeric,'weekly cadence preserves time');
select throws_ok($$select record_group_match_result('b2690000-0000-4000-8000-000000000022',1,0,'')$$,'P0002',null,'host cannot record result for pending team');
select lives_ok($$select record_group_match_result('b2690000-0000-4000-8000-000000000021',1,0,'recorded')$$,'host records result');
select throws_ok($$select record_group_match_result('b2690000-0000-4000-8000-000000000021',2,0,'')$$,'23505',null,'score is recorded only once');
select lives_ok($$select review_group_match('b2690000-0000-4000-8000-000000000021',4,'Good opponent')$$,'host leaves review');

set local request.jwt.claim.sub='b2690000-0000-4000-8000-000000000003';
select is_empty($$select application_id from group_match_results where application_id='b2690000-0000-4000-8000-000000000021'$$,'outside user cannot see scores');
select is_empty($$select id from group_match_reviews where application_id='b2690000-0000-4000-8000-000000000021'$$,'outside user cannot see reviews');
select throws_ok($$select review_group_match('b2690000-0000-4000-8000-000000000021',5,'spoof')$$,'P0002',null,'outside user cannot review');
select is_empty($$select id from group_notifications where group_id='b2690000-0000-4000-8000-000000000010'$$,'outside user cannot see recipient alerts');

set local request.jwt.claim.sub='b2690000-0000-4000-8000-000000000002';
select is((select host_score from group_match_results where application_id='b2690000-0000-4000-8000-000000000021'),1,'away representative reads the score');
select lives_ok($$select review_group_match('b2690000-0000-4000-8000-000000000021',5,'Good match')$$,'away representative can review');
select throws_ok($$select review_group_match('b2690000-0000-4000-8000-000000000021',5,'duplicate')$$,'23505',null,'only one review per side');
select is((select count(*) from group_match_reviews where application_id='b2690000-0000-4000-8000-000000000021'),2::bigint,'both side reviews are visible to participants');
select is((select count(*) from group_notifications where group_id='b2690000-0000-4000-8000-000000000010' and kind='match_result'),1::bigint,'away representative gets score alert');
select lives_ok($$select read_group_notification((select id from group_notifications where group_id='b2690000-0000-4000-8000-000000000010' and kind='match_result'))$$,'recipient marks alert read');
select is((select count(*) from group_notifications where group_id='b2690000-0000-4000-8000-000000000010' and kind='match_result' and read_at is not null),1::bigint,'read state persisted');
select lives_ok($$select apply_to_group('b2690000-0000-4000-8000-000000000011',2,'Away','')$$,'future match accepts team');

set local request.jwt.claim.sub='b2690000-0000-4000-8000-000000000001';
select is((select count(*) from group_notifications where group_id='b2690000-0000-4000-8000-000000000011' and kind='application_received'),1::bigint,'new application alerts organizer');
select lives_ok($$select change_group_application('b2690000-0000-4000-8000-000000000011',(select id from group_applications where group_id='b2690000-0000-4000-8000-000000000011'),'approved')$$,'host approves future team');
select throws_ok($$select record_group_match_result((select id from group_applications where group_id='b2690000-0000-4000-8000-000000000011'),3,0,'too early')$$,'P0002',null,'result blocked before scheduled start');

select * from finish();
rollback;
