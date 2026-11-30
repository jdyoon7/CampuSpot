begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(25);

insert into auth.users(id) values
  ('a8930000-0000-4000-8000-000000000001'),
  ('a8930000-0000-4000-8000-000000000002'),
  ('a8930000-0000-4000-8000-000000000003');
insert into universities(id, name) values ('a8930000-0000-4000-8000-000000000010','CampuSpot Group QA');
insert into university_verifications(user_id, university_id, school_email, expires_at) values
  ('a8930000-0000-4000-8000-000000000001','a8930000-0000-4000-8000-000000000010','host@campusspot-group.test',now()+interval '10 days'),
  ('a8930000-0000-4000-8000-000000000002','a8930000-0000-4000-8000-000000000010','member@campusspot-group.test',now()+interval '10 days');
insert into group_recruitments(id, organizer_id, kind, category, title, description, starts_at, format, venue, fee_krw, capacity)
values ('a8930000-0000-4000-8000-000000000020','a8930000-0000-4000-8000-000000000001','meetup','sports','Group QA open','test',now()+interval '2 days','offline','campus',0,2);
insert into group_recruitments(id, organizer_id, university_id, kind, category, title, description, starts_at, format, venue, fee_krw, capacity, party_name)
values ('a8930000-0000-4000-8000-000000000021','a8930000-0000-4000-8000-000000000001','a8930000-0000-4000-8000-000000000010','match','sports','Group QA school','test',now()+interval '2 days','offline','campus',0,2,'Home club');

set local role anon;
select is((select count(*) from group_recruitments where title like 'Group QA %'),1::bigint,'guest only sees public recruitments');
select throws_ok('select id from group_applications','42501',null,'guest cannot see applications');
reset role;

set local role authenticated;
set local request.jwt.claim.sub='a8930000-0000-4000-8000-000000000003';
select is_empty($q$select id from group_recruitments where id='a8930000-0000-4000-8000-000000000021'$q$,'unverified student cannot see private recruitment');
select throws_ok($q$select apply_to_group('a8930000-0000-4000-8000-000000000021',1,'visitor','')$q$,'P0002',null,'unverified student cannot apply to private recruitment');
select throws_ok($q$select save_group_recruitment('Hidden','test','sports',now()+interval '1 day','offline','campus',0,2,'meetup',true,'')$q$,'42501',null,'unverified student cannot create a school-only recruitment');
select lives_ok($q$select apply_to_group('a8930000-0000-4000-8000-000000000020',2,'Team Two','private note')$q$,'representative can apply for two');
select set_config('groups.test.app3',(select id::text from group_applications where group_id='a8930000-0000-4000-8000-000000000020'),true);
select throws_ok($q$select apply_to_group('a8930000-0000-4000-8000-000000000020',1,'','')$q$,'23505',null,'duplicate applications rejected');
select throws_ok($q$select change_group_application('a8930000-0000-4000-8000-000000000020',current_setting('groups.test.app3')::uuid,'approved')$q$,'22023',null,'applicant cannot approve their own row');

set local request.jwt.claim.sub='a8930000-0000-4000-8000-000000000002';
select is((select count(*) from group_recruitments where id='a8930000-0000-4000-8000-000000000021'),1::bigint,'verified same-school student can read');
select throws_ok($q$select apply_to_group('a8930000-0000-4000-8000-000000000021',1,'','')$q$,'22023',null,'team match requires a named team');
select lives_ok($q$select apply_to_group('a8930000-0000-4000-8000-000000000021',2,'Away club','')$q$,'verified team can apply to school match');
select is_empty($q$select id from group_applications where id=current_setting('groups.test.app3')::uuid$q$,'other members cannot see private application');
select throws_ok($q$select change_group_application('a8930000-0000-4000-8000-000000000020',current_setting('groups.test.app3')::uuid,'withdrawn')$q$,'P0002',null,'other members cannot change private application');
select lives_ok($q$select apply_to_group('a8930000-0000-4000-8000-000000000020',2,'Team One','')$q$,'pending applications may compete for the same seats');
select set_config('groups.test.app2',(select id::text from group_applications where group_id='a8930000-0000-4000-8000-000000000020'),true);
select throws_ok($q$update group_recruitments set approved_seats=0$q$,'42501',null,'clients cannot overwrite approved totals');

set local request.jwt.claim.sub='a8930000-0000-4000-8000-000000000001';
select is((select count(*) from group_applications where group_id='a8930000-0000-4000-8000-000000000020'),2::bigint,'host can review the applications');
select lives_ok($q$select change_group_application('a8930000-0000-4000-8000-000000000020',current_setting('groups.test.app2')::uuid,'approved')$q$,'host can approve');
select is((select remaining_seats from group_recruitments where id='a8930000-0000-4000-8000-000000000020'),0,'approval reserves all available seats');
select throws_ok($q$select change_group_application('a8930000-0000-4000-8000-000000000020',current_setting('groups.test.app3')::uuid,'approved')$q$,'22023',null,'capacity is enforced after an approval');
select throws_ok($q$select save_group_recruitment('Smaller','test','sports',now()+interval '1 day','offline','campus',0,1,'meetup',false,'','a8930000-0000-4000-8000-000000000020')$q$,'22023',null,'cannot shrink below approved attendance');
select lives_ok($q$select change_group_application('a8930000-0000-4000-8000-000000000020',current_setting('groups.test.app2')::uuid,'removed')$q$,'host can release the seats');
select is((select remaining_seats from group_recruitments where id='a8930000-0000-4000-8000-000000000020'),2,'released seats become available');
select lives_ok($q$select set_group_recruitment_status('a8930000-0000-4000-8000-000000000020','canceled')$q$,'host can cancel recruitment');
select throws_ok($q$select set_group_recruitment_status('a8930000-0000-4000-8000-000000000020','open')$q$,'P0002',null,'cancellation is final');
select lives_ok($q$select save_group_recruitment('New QA group','test','sports',now()+interval '1 day','offline','campus',0,2,'meetup',true,'')$q$,'verified user can create a same-school recruitment');
select * from finish();
rollback;
