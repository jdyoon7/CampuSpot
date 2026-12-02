begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users(id) values
 ('f9270000-0000-4000-8000-000000000001'),
 ('f9270000-0000-4000-8000-000000000002'),
 ('f9270000-0000-4000-8000-000000000003');
insert into universities(id,name) values ('f9270000-0000-4000-8000-000000000010','Group follow verification fixture');
insert into university_verifications(user_id,university_id,school_email,expires_at)
values
 ('f9270000-0000-4000-8000-000000000001','f9270000-0000-4000-8000-000000000010','host@group-follow.test',now()+interval '1 day'),
 ('f9270000-0000-4000-8000-000000000002','f9270000-0000-4000-8000-000000000010','member@group-follow.test',now()+interval '1 day');

set local role anon;
select throws_ok('select * from group_category_subscriptions','42501',null,'guests cannot read subscriptions');
reset role;
set local role authenticated;
set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000002';
select lives_ok($$select set_group_category_subscription('sports',true)$$,'member follows an activity');
select lives_ok($$select set_group_category_subscription('sports',true)$$,'following twice succeeds');
select is((select count(*) from group_category_subscriptions),1::bigint,'follow is idempotent');
select throws_ok($$select set_group_category_subscription('missing-fixture-category',true)$$,'22023',null,'unknown activity cannot be followed');

set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000003';
select is_empty('select id from group_category_subscriptions','another member cannot see preferences');
select lives_ok($$select set_group_category_subscription('sports',true)$$,'outside member can follow public activity');

set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000001';
select set_group_category_subscription('sports',true);
select save_group_recruitment('Follow QA public','test','sports',now()+interval '1 day','offline','campus',0,3,'meetup',false,'');
select save_group_recruitment('Follow QA restricted','test','sports',now()+interval '1 day','offline','campus',0,3,'match',true,'Team');
select save_group_recruitment('Follow QA different','test','hobby',now()+interval '1 day','offline','campus',0,3,'meetup',false,'');
select create_weekly_group_series('Follow QA weekly','test','sports',now()+interval '1 day','offline','campus',0,3,false,'',4);
set constraints group_category_subscriber_notification immediate;
select is((select count(*) from group_notifications where kind='category_new'),0::bigint,'host gets no alert for own groups');

set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000002';
select is((select count(*) from group_notifications where kind='category_new'),3::bigint,'verified follower sees public, restricted and weekly alerts');
select is((select count(*) from group_notifications n join group_recruitments g on g.id=n.group_id where n.kind='category_new' and g.title='Follow QA weekly'),1::bigint,'weekly series sends one alert');
select is((select g.occurrence from group_notifications n join group_recruitments g on g.id=n.group_id where g.title='Follow QA weekly'),1,'alert links to first occurrence');

set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000003';
select is((select count(*) from group_notifications where kind='category_new'),2::bigint,'unverified follower receives neither restricted nor unrelated categories');
select lives_ok($$select set_group_category_subscription('sports',false)$$,'member can unfollow');
select is_empty('select id from group_category_subscriptions','subscription removed');

set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000001';
select save_group_recruitment('Follow QA after','test','sports',now()+interval '1 day','offline','campus',0,3,'meetup',false,'');
set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000003';
select is((select count(*) from group_notifications where kind='category_new'),2::bigint,'no new notification after unfollow');
set local request.jwt.claim.sub='f9270000-0000-4000-8000-000000000002';
select is((select count(*) from group_notifications where kind='category_new'),4::bigint,'other follower still receives alerts');

select * from finish();
rollback;
