import { useEffect, useState } from 'react';
import { errorFor } from '../../shared/auth/account';
import { formatKoreanDate } from '../../shared/lib/date';
import { ActionForm } from '../auth/ActionForm';
import {
  decideSchedule,
  listMatchProposals,
  proposeSchedule,
  type ScheduleDecision,
} from './schedule';

const statusLabels: Record<string, string> = {
  pending: '응답 대기',
  accepted: '수락',
  declined: '거절',
  withdrawn: '철회',
  superseded: '효력 종료',
};
const decisionMessages: Record<string, string> = {
  accepted: '제안을 수락했고 대결 일정에 반영했습니다.',
  declined: '일정 제안을 거절했습니다.',
  withdrawn: '일정 제안을 철회했습니다.',
  superseded:
    '기존 경기 정보가 바뀌었거나 시간이 지나 제안의 효력이 끝났습니다.',
};
type Proposals = Awaited<ReturnType<typeof listMatchProposals>>;

export function MatchSchedule({
  applicationId,
  userId,
  canPropose,
  onChanged,
}: {
  applicationId: string;
  userId: string;
  canPropose: boolean;
  onChanged: (message: string) => void;
}) {
  const [rows, setRows] = useState<Proposals>();
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    let active = true;
    void listMatchProposals(applicationId).then(
      (data) => {
        if (active) setRows(data);
      },
      (error) => {
        if (active) setFailure(errorFor(error).message);
      },
    );
    return () => {
      active = false;
    };
  }, [applicationId, attempt]);

  function reload() {
    setFailure('');
    setAttempt((value) => value + 1);
  }

  async function respond(id: string, decision: ScheduleDecision) {
    const status = await decideSchedule(id, decision);
    onChanged(decisionMessages[status] ?? '일정 제안을 처리했습니다.');
  }

  return (
    <details
      className="core-form groups-form"
      open={rows?.some((row) => row.status === 'pending') || undefined}
    >
      <summary>대결 일정 조율</summary>
      {failure ? (
        <p role="alert">
          {failure}{' '}
          <button type="button" onClick={reload}>
            다시 확인
          </button>
        </p>
      ) : !rows ? (
        <p role="status">일정 제안을 불러오는 중입니다.</p>
      ) : (
        <div className="core-stack">
          {rows.length > 0 && (
            <ul className="core-stack">
              {rows.map((row) => (
                <li key={row.id}>
                  <strong>
                    {row.proposer_id === userId ? '내 제안' : '상대 팀 제안'} ·{' '}
                    {statusLabels[row.status]}
                  </strong>
                  <p>
                    기존 {formatKoreanDate(row.previous_starts_at)} ·{' '}
                    {row.previous_venue}
                  </p>
                  <p>
                    제안 {formatKoreanDate(row.proposed_starts_at)} ·{' '}
                    {row.proposed_venue}
                  </p>
                  {row.note && <p className="core-copy">{row.note}</p>}
                  {row.status === 'pending' && (
                    <div className="core-actions">
                      {row.proposer_id === userId ? (
                        <ActionForm
                          label="제안 철회"
                          submit={() => respond(row.id, 'withdrawn')}
                        />
                      ) : (
                        <>
                          {canPropose && (
                            <ActionForm
                              label="제안 수락"
                              submit={() => respond(row.id, 'accepted')}
                            />
                          )}
                          <ActionForm
                            label="제안 거절"
                            submit={() => respond(row.id, 'declined')}
                          />
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canPropose && !rows.some((row) => row.status === 'pending') && (
            <ActionForm
              label="일정 제안 보내기"
              submit={async (form) => {
                await proposeSchedule(applicationId, form);
                reload();
                return '상대 팀에게 일정 제안을 보냈습니다.';
              }}
            >
              <label>
                제안 시간 (한국 시간)
                <input type="datetime-local" required name="starts_at" />
              </label>
              <label>
                제안 장소
                <input name="venue" required maxLength={160} />
              </label>
              <label>
                전달할 말<textarea name="note" rows={2} maxLength={500} />
              </label>
            </ActionForm>
          )}
          {!canPropose && (
            <p>
              승인된 상대가 한 팀인 대결만 시작 전에 일정을 합의할 수 있습니다.
            </p>
          )}
        </div>
      )}
    </details>
  );
}
