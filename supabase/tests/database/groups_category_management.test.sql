begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users(id) values
  ('e7200000-0000-4000-8000-000000000001'),
  ('e7200000-0000-4000-8000-000000000002');
insert into user_roles(user_id, role) values ('e7200000-0000-4000-8000-000000000002','admin');

set local role anon;
select is((select label from group_categories where slug='sports'),'스포츠','seed retains existing category');
select throws_ok($$select save_group_category('qa-pingpong','QA 탁구',true)$$,'42501',null,'guest cannot create a category');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='e7200000-0000-4000-8000-000000000001';
select throws_ok($$select save_group_category('qa-pingpong','QA 탁구',true)$$,'42501',null,'normal member cannot create a category');

set local request.jwt.claim.sub='e7200000-0000-4000-8000-000000000002';
select lives_ok($$select save_group_category('qa-pingpong','QA 탁구',true)$$,'admin may add activity');
select throws_ok($$select save_group_category('qa-pingpong-two','QA 탁구',true)$$,'23505',null,'duplicate labels are rejected');
select set_config('groups.qa.revision',(select updated_at::text from group_categories where slug='qa-pingpong'),true);

set local request.jwt.claim.sub='e7200000-0000-4000-8000-000000000001';
select lives_ok($$select save_group_recruitment('Category fixture','test','qa-pingpong',now()+interval '2 days','offline','campus',0,5,'meetup',false,'')$$,'member can choose an active category');
select set_config('groups.qa.id',(select id::text from group_recruitments where title='Category fixture'),true);
select throws_ok($$select save_group_recruitment('Unknown case','test','qa-unknown',now()+interval '2 days','offline','campus',0,5,'meetup',false,'')$$,'22023',null,'unknown category cannot be written');

set local request.jwt.claim.sub='e7200000-0000-4000-8000-000000000002';
select lives_ok($$select save_group_category('qa-pingpong','QA 실내 탁구',false,current_setting('groups.qa.revision')::timestamptz)$$,'admin may rename and deactivate');
select throws_ok($$select save_group_category('qa-pingpong','QA stale',true,current_setting('groups.qa.revision')::timestamptz)$$,'40001',null,'stale admin edit is rejected');
select throws_ok($$update group_categories set active=true where slug='qa-pingpong'$$,'42501',null,'admin UI must use audited RPC');

set local request.jwt.claim.sub='e7200000-0000-4000-8000-000000000001';
select is((select c.label from group_recruitments g join group_categories c on g.category=c.slug where g.id=current_setting('groups.qa.id')::uuid),'QA 실내 탁구','existing recruitment still reads renamed inactive field');
select throws_ok($$select save_group_recruitment('Inactive category new','test','qa-pingpong',now()+interval '2 days','offline','campus',0,5,'meetup',false,'')$$,'22023',null,'inactive fields cannot be selected for new groups');
select lives_ok($$select save_group_recruitment('Category fixture','Edit details','qa-pingpong',now()+interval '2 days','offline','campus',0,5,'meetup',false,'',current_setting('groups.qa.id')::uuid)$$,'existing group can retain inactive field while editing');
select lives_ok($$select save_group_recruitment('Category fixture','Edit active category','sports',now()+interval '2 days','offline','campus',0,5,'meetup',false,'',current_setting('groups.qa.id')::uuid)$$,'owner can switch an existing group to an active field');
select throws_ok($$select * from core_private.group_category_audit$$,'42501',null,'audit remains private');
reset role;
select is((select count(*) from core_private.group_category_audit l join group_categories c on l.category_id=c.id where c.slug='qa-pingpong'),2::bigint,'accepted create and update are each audited');

select * from finish();
rollback;
