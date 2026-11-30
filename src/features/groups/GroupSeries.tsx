import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { client } from '../../shared/auth/account';
import { formatKoreanDate } from '../../shared/lib/date';
import { groupPath } from './api';

type Occurrence = {
  id: string;
  starts_at: string;
  occurrence: number | null;
  status: string;
};

export function GroupSeries({
  seriesId,
  activeId,
}: {
  seriesId: string;
  activeId: string;
}) {
  const [rows, setRows] = useState<Occurrence[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void client()
      .from('group_recruitments')
      .select('id,starts_at,occurrence,status')
      .eq('series_id', seriesId)
      .order('occurrence')
      .limit(8)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setFailed(true);
        else setRows(data);
      });
    return () => {
      active = false;
    };
  }, [seriesId]);
  return (
    <section className="core-panel core-stack">
      <h2>정기 모임 일정</h2>
      {failed ? (
        <p role="alert">다른 회차를 불러오지 못했습니다.</p>
      ) : !rows ? (
        <p role="status">회차를 불러오는 중입니다.</p>
      ) : (
        <ul className="core-stack">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                className="core-post-link"
                to={groupPath(row.id, 'meetup')}
                aria-current={row.id === activeId ? 'page' : undefined}
              >
                {row.occurrence}회 · {formatKoreanDate(row.starts_at)}
                {row.status === 'canceled' ? ' · 취소됨' : ''}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
