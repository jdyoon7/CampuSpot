import { z } from 'zod';
import { AccountError, client } from '../../shared/auth/account';

const proposalInput = z.object({
  starts_at: z.iso.datetime({ local: true, precision: -1 }),
  venue: z.string().trim().min(1).max(160),
  note: z.string().trim().max(500),
});
export type ScheduleDecision = 'accepted' | 'declined' | 'withdrawn';

export async function listMatchProposals(applicationId: string) {
  const { data, error } = await client()
    .from('group_match_schedule_proposals')
    .select(
      'id,proposer_id,previous_starts_at,previous_venue,proposed_starts_at,proposed_venue,note,status,created_at',
    )
    .eq('application_id', applicationId)
    .order('created_at', { ascending: false })
    .order('id')
    .limit(8);
  if (error)
    throw new AccountError(
      'proposal_load_failed',
      '일정 제안을 불러오지 못했습니다.',
      true,
    );
  return data;
}

export async function proposeSchedule(applicationId: string, form: FormData) {
  const parsed = proposalInput.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    throw new AccountError(
      'invalid_schedule',
      '제안할 시간과 장소를 확인해 주세요.',
    );
  const start = new Date(parsed.data.starts_at + '+09:00');
  if (!(start.getTime() > Date.now()))
    throw new AccountError(
      'invalid_schedule',
      '현재보다 뒤의 시간을 선택해 주세요.',
    );
  const { error } = await client().rpc('propose_group_match_schedule', {
    p_application_id: applicationId,
    p_starts_at: start.toISOString(),
    p_venue: parsed.data.venue,
    p_note: parsed.data.note,
  });
  if (error?.code === '23505')
    throw new AccountError(
      'schedule_pending',
      '처리되지 않은 일정 제안이 있습니다. 먼저 수락·거절하거나 철회해 주세요.',
    );
  if (error)
    throw new AccountError(
      'proposal_failed',
      '일정 제안을 저장하지 못했습니다. 현재 시간이나 참가 팀을 확인해 주세요.',
      true,
    );
}

export async function decideSchedule(id: string, decision: ScheduleDecision) {
  const { data, error } = await client().rpc('decide_group_match_schedule', {
    p_id: id,
    p_decision: decision,
  });
  if (error)
    throw new AccountError(
      'proposal_decision_failed',
      '이미 처리됐거나 응답할 수 없는 제안입니다.',
      true,
    );
  return data;
}
