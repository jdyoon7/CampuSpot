begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users(id) values
  ('d9260000-0000-4000-8000-000000000001'),
  ('d9260000-0000-4000-8000-000000000002'),
  ('d9260000-0000-4000-8000-000000000003');
insert into user_roles(user_id, role) values ('d9260000-0000-4000-8000-000000000003', 'admin');

set local role anon;
select throws_ok('select id from community_posts','42501',null,'guests cannot read the member board');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = 'd9260000-0000-4000-8000-000000000001';
select lives_ok($$insert into community_posts(title,body) values ('CampuSpot community QA','test')$$, 'member can publish');
select is((select author_id from community_posts where title='CampuSpot community QA'),auth.uid(),'author assigned by the server');
select throws_ok($$insert into community_posts(author_id,title,body) values ('d9260000-0000-4000-8000-000000000002','spoof','test')$$,'42501',null,'member cannot forge authorship');
select throws_ok($$insert into community_posts(title,body) values (E'\t\n','test')$$,'23514',null,'blank titles rejected');
select lives_ok($$update community_posts set body='actual edit' where title='CampuSpot community QA'$$, 'author can edit');
select lives_ok($$insert into community_comments(post_id,body) select id,'owner comment' from community_posts where title='CampuSpot community QA'$$, 'author can comment');

set local request.jwt.claim.sub = 'd9260000-0000-4000-8000-000000000002';
select is_empty($$update community_posts set title='tampered' where title='CampuSpot community QA' returning id$$,'another member cannot edit');
select is_empty($$delete from community_comments where body='owner comment' returning id$$,'another member cannot delete the comment');
select throws_ok($$select hide_community_post((select id from community_posts where title='CampuSpot community QA'),'unauthorized')$$,'42501',null,'member cannot moderate');
select lives_ok($$insert into community_comments(post_id,body) select id,'another comment' from community_posts where title='CampuSpot community QA'$$, 'other members can comment');

set local request.jwt.claim.sub = 'd9260000-0000-4000-8000-000000000003';
select throws_ok($$select hide_community_post((select id from community_posts where title='CampuSpot community QA'),E'\t\n')$$,'22023',null,'moderation needs a reason');
select lives_ok($$select hide_community_post((select id from community_posts where title='CampuSpot community QA'),'test audit')$$,'administrator can hide');
select is_empty($$select id from community_posts where title='CampuSpot community QA'$$,'hidden posts disappear');
select is_empty($$select id from community_comments where body in ('owner comment','another comment')$$,'comments on hidden posts disappear');
reset role;
select is((select count(*) from core_private.community_moderation_log l join community_posts p on p.id=l.post_id where p.title='CampuSpot community QA' and l.reason='test audit'),1::bigint,'one audit record is written');
select * from finish();
rollback;
