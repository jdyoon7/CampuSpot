import { z } from 'zod';
import { AccountError, client } from '../../shared/auth/account';

const score = z.coerce.number().int().min(0).max(999);
const scoreInput = z.object({
  host: score,
  away: score,
  note: z.string().trim().max(500),
});
const reviewInput = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().min(1).max(500),
});

export async function getMatchResult(applicationId: string) {
  const { data, error } = await client()
    .from('group_match_results')
    .select(
      'host_score,away_score,note,group_match_reviews(id,side,rating,body)',
    )
    .eq('application_id', applicationId)
    .maybeSingle();
  if (error)
    throw new AccountError(
      'match_load_failed',
      '경기 결과를 불러오지 못했습니다.',
      true,
    );
  return data;
}

export async function saveResult(applicationId: string, form: FormData) {
  const parsed = scoreInput.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    throw new AccountError(
      'invalid_match_score',
      '점수를 0~999 사이로 입력해 주세요.',
    );
  const { host, away, note } = parsed.data;
  const { error } = await client().rpc('record_group_match_result', {
    p_application_id: applicationId,
    p_host_score: host,
    p_away_score: away,
    p_note: note,
  });
  if (error)
    throw new AccountError(
      'match_save_failed',
      '결과를 저장하지 못했습니다. 이미 등록됐는지 확인해 주세요.',
      true,
    );
}

export async function saveMatchReview(applicationId: string, form: FormData) {
  const parsed = reviewInput.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    throw new AccountError(
      'invalid_match_review',
      '별점과 후기를 입력해 주세요.',
    );
  const { error } = await client().rpc('review_group_match', {
    p_application_id: applicationId,
    p_rating: parsed.data.rating,
    p_body: parsed.data.body,
  });
  if (error)
    throw new AccountError(
      'review_save_failed',
      '후기를 저장하지 못했습니다. 이미 작성했는지 확인해 주세요.',
      true,
    );
}
