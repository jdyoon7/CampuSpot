import { z } from 'zod';
import { AccountError, client } from '../../shared/auth/account';

const pageSize = 20;
const text = (max: number) => z.string().trim().min(1).max(max);
const postInput = z.object({ title: text(100), body: text(3000) });
const commentInput = text(1000);

const postFields = 'id,author_id,title,body,created_at,profiles(nickname)';

function failure(message: string) {
  return new AccountError('community_request_failed', message, true);
}

export async function listPosts(page: number) {
  const start = page * pageSize;
  const { data, error } = await client()
    .from('community_posts')
    .select('id,title,created_at,profiles(nickname)')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(start, start + pageSize);
  if (error) throw failure('게시글을 불러오지 못했습니다.');
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}

export async function getPost(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await client()
    .from('community_posts')
    .select(postFields)
    .eq('id', id)
    .maybeSingle();
  if (error) throw failure('게시글을 불러오지 못했습니다.');
  return data;
}

export async function savePost(form: FormData, id?: string) {
  const parsed = postInput.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    throw new AccountError('invalid_post', '제목과 내용을 입력해 주세요.');
  const table = client().from('community_posts');
  const write = id
    ? table.update(parsed.data).eq('id', id)
    : table.insert(parsed.data);
  const { data, error } = await write.select('id').maybeSingle();
  if (error || !data) throw failure('게시글을 저장하지 못했습니다.');
  return data.id;
}

export async function removePost(id: string) {
  const { data, error } = await client()
    .from('community_posts')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error || !data) throw failure('게시글을 삭제하지 못했습니다.');
}

export async function listComments(postId: string, page: number) {
  const start = page * pageSize;
  const { data, error } = await client()
    .from('community_comments')
    .select('id,author_id,body,created_at,profiles(nickname)')
    .eq('post_id', postId)
    .order('created_at')
    .order('id')
    .range(start, start + pageSize);
  if (error) throw failure('댓글을 불러오지 못했습니다.');
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}

export async function addComment(
  postId: string,
  body: FormDataEntryValue | null,
) {
  const parsed = commentInput.safeParse(body);
  if (!parsed.success)
    throw new AccountError(
      'invalid_comment',
      '댓글을 1~1,000자로 입력해 주세요.',
    );
  const { error } = await client()
    .from('community_comments')
    .insert({ post_id: postId, body: parsed.data });
  if (error) throw failure('댓글을 등록하지 못했습니다.');
}

export async function removeComment(id: string) {
  const { data, error } = await client()
    .from('community_comments')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error || !data) throw failure('댓글을 삭제하지 못했습니다.');
}

export async function hidePost(id: string, reason: FormDataEntryValue | null) {
  const parsed = text(500).safeParse(reason);
  if (!parsed.success)
    throw new AccountError('invalid_reason', '숨기는 사유를 입력해 주세요.');
  const { error } = await client().rpc('hide_community_post', {
    p_post_id: id,
    p_reason: parsed.data,
  });
  if (error) throw failure('게시글을 숨기지 못했습니다.');
}
