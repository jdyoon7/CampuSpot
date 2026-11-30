import { useEffect, useState } from 'react';
import { errorFor } from '../../shared/auth/account';
import { ActionForm } from '../auth/ActionForm';
import { getMatchResult, saveMatchReview, saveResult } from './results';

type Result = Awaited<ReturnType<typeof getMatchResult>>;

export function MatchResult({
  applicationId,
  side,
}: {
  applicationId: string;
  side: 'host' | 'away';
}) {
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getMatchResult(applicationId).then(
      (data) => {
        if (active) setResult(data);
      },
      (error) => {
        if (active) setFailed(errorFor(error).message);
      },
    );
    return () => {
      active = false;
    };
  }, [applicationId, attempt]);

  function refresh() {
    setFailed('');
    setAttempt((value) => value + 1);
  }

  return (
    <details className="core-form groups-form">
      <summary>경기 결과와 후기</summary>
      {failed ? (
        <p role="alert">
          {failed}{' '}
          <button type="button" onClick={refresh}>
            다시 확인
          </button>
        </p>
      ) : result === undefined ? (
        <p role="status">결과를 불러오는 중입니다.</p>
      ) : !result ? (
        side === 'host' ? (
          <ActionForm
            label="경기 결과 기록"
            submit={async (form) => {
              await saveResult(applicationId, form);
              refresh();
            }}
          >
            <label>
              주최 팀 점수
              <input type="number" min={0} max={999} required name="host" />
            </label>
            <label>
              상대 팀 점수
              <input type="number" min={0} max={999} required name="away" />
            </label>
            <label>
              경기 메모
              <textarea name="note" maxLength={500} rows={2} />
            </label>
          </ActionForm>
        ) : (
          <p>주최 팀이 아직 결과를 기록하지 않았습니다.</p>
        )
      ) : (
        <div className="core-stack">
          <p>
            <strong>
              주최 팀 {result.host_score} : {result.away_score} 상대 팀
            </strong>
          </p>
          {result.note && <p className="core-copy">{result.note}</p>}
          <p>후기는 두 팀 대표가 볼 수 있습니다.</p>
          {result.group_match_reviews.length > 0 && (
            <ul className="core-stack">
              {result.group_match_reviews.map((review) => (
                <li key={review.id}>
                  <strong>
                    {review.side === 'host' ? '주최 팀' : '상대 팀'} 후기 ·{' '}
                    {review.rating}/5
                  </strong>
                  <p className="core-copy">{review.body}</p>
                </li>
              ))}
            </ul>
          )}
          {!result.group_match_reviews.some(
            (review) => review.side === side,
          ) && (
            <ActionForm
              label="후기 등록"
              submit={async (form) => {
                await saveMatchReview(applicationId, form);
                refresh();
                return '후기를 등록했습니다.';
              }}
            >
              <label>
                별점
                <select name="rating" defaultValue="5">
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <option key={rating} value={rating}>
                      {rating}점
                    </option>
                  ))}
                </select>
              </label>
              <label>
                경기 후기
                <textarea required maxLength={500} name="body" rows={3} />
              </label>
            </ActionForm>
          )}
        </div>
      )}
    </details>
  );
}
