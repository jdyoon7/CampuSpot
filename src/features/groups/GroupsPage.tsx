import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../../shared/auth/useAuth';
import { formatKoreanDate } from '../../shared/lib/date';
import { ReportList } from '../discounts/components/ReportList';
import {
  formats,
  groupListPath,
  groupPath,
  groupState,
  listGroups,
  type Filters,
  type Group,
} from './api';

import { useGroupCategories } from './categories';

export function GroupFacts({ group }: { group: Group }) {
  const category = group.group_categories?.label ?? group.category;
  const format = formats[group.format as keyof typeof formats];
  return (
    <div className="core-stack">
      <p>
        {groupState(group)} · {category} · {format}
        {group.university_id ? ' · 같은 학교' : ''}
        {group.occurrence ? ` · 정기 모임 ${group.occurrence}회` : ''}
      </p>
      <p>
        {formatKoreanDate(group.starts_at)} · {group.venue}
      </p>
      <p>
        {group.fee_krw === 0
          ? '무료'
          : `예상 참가비 ${group.fee_krw.toLocaleString('ko-KR')}원`}
        {' · '}승인 {group.approved_seats}명 / 모집 {group.capacity}명{' · '}
        잔여 {group.remaining_seats}명
      </p>
      {group.party_name && <p>주최 팀 {group.party_name}</p>}
    </div>
  );
}

const defaultFilters: Filters = {
  query: '',
  category: '',
  format: '',
  openOnly: true,
  freeOnly: false,
};

const optionalDate = z.union([z.literal(''), z.iso.date()]);
const maximumFee = z.coerce.number().int().min(0).max(10000000);
const seats = z.coerce.number().int().min(1).max(200);

function koreanDayStart(day: string) {
  return Date.parse(day + 'T00:00:00+09:00');
}

export default function GroupsPage({
  kind = 'meetup',
}: {
  kind?: 'meetup' | 'match';
}) {
  const { state } = useAuth();
  const verifiedSchool =
    state.status === 'ready' ? state.account.verifiedUniversityId : null;
  const categoryCatalog = useGroupCategories();
  const [filters, setFilters] = useState(defaultFilters);
  const [revision, setRevision] = useState(0);
  const [searchError, setSearchError] = useState('');
  const load = useCallback(
    (page: number) => listGroups(kind, filters, page, verifiedSchool),
    [kind, filters, verifiedSchool],
  );

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const from = optionalDate.safeParse(data.get('starts_on'));
    const until = optionalDate.safeParse(data.get('ends_on'));
    const fee = maximumFee.safeParse(data.get('max_fee') || 0);
    const remaining = seats.safeParse(data.get('min_seats') || 1);
    if (
      !from.success ||
      !until.success ||
      !fee.success ||
      !remaining.success ||
      (from.data && until.data && from.data > until.data)
    ) {
      setSearchError('검색 기간, 최대 참가비와 필요한 자리를 확인해 주세요.');
      return;
    }
    setSearchError('');
    setFilters({
      query: String(data.get('query') ?? '').trim(),
      category: String(data.get('category') ?? ''),
      format: String(data.get('format') ?? ''),
      openOnly: data.has('open_only'),
      freeOnly: data.has('free_only'),
      startsOn: from.data
        ? new Date(koreanDayStart(from.data)).toISOString()
        : undefined,
      endsOn: until.data
        ? new Date(koreanDayStart(until.data) + 86400000).toISOString()
        : undefined,
      maxFee: data.get('max_fee') ? fee.data : undefined,
      minSeats: data.get('min_seats') ? remaining.data : undefined,
      venue: String(data.get('venue') ?? '').trim(),
      recurringOnly: data.has('recurring_only'),
      schoolOnly: Boolean(verifiedSchool) && data.has('school_only'),
    });
    setRevision((value) => value + 1);
  }

  return (
    <article className="core-page">
      <header className="core-home-intro">
        <h1>{kind === 'match' ? '단체 대결' : '모임·대결'}</h1>
        <p>
          {kind === 'match'
            ? '학교·동아리·친구 팀과 대결할 상대를 찾아보세요.'
            : '같이 운동하거나 게임하고 취미를 즐길 사람을 찾아보세요.'}
        </p>
      </header>
      <div className="core-actions">
        <Link
          className="core-post-link"
          to={kind === 'match' ? '/groups' : '/groups/matches'}
        >
          {kind === 'match' ? '일반 모임 보기' : '단체 대결 보기'}
        </Link>
        {state.status === 'ready' && (
          <Link className="core-post-link" to={groupListPath(kind) + '/new'}>
            {kind === 'match' ? '대결 모집하기' : '모임 만들기'}
          </Link>
        )}
        {state.status === 'ready' && (
          <>
            <Link to="/groups/mine">내 모임·대결</Link>
            <Link to="/groups/notifications">모임 알림</Link>
          </>
        )}
        {state.status === 'signed-out' && (
          <Link to="/me">모집하려면 로그인</Link>
        )}
      </div>
      {state.status === 'unconfigured' ? (
        <p role="status">서비스 연결 후 모임을 볼 수 있어요.</p>
      ) : (
        <>
          <form
            className="core-panel core-form groups-search"
            role="search"
            aria-label="모집 검색"
            onSubmit={search}
          >
            <label>
              모집 제목
              <input name="query" type="search" maxLength={100} />
            </label>
            <label>
              활동 분야
              <select name="category">
                <option value="">전체</option>
                {categoryCatalog.items?.map((category) => (
                  <option key={category.id} value={category.slug}>
                    {category.label}
                    {category.active ? '' : ' (기존 모집)'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              참여 방식
              <select name="format">
                <option value="">전체</option>
                {Object.entries(formats).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="core-actions groups-filters">
              <label>
                <input name="open_only" type="checkbox" defaultChecked /> 모집
                중만
              </label>
              <label>
                <input name="free_only" type="checkbox" /> 무료만
              </label>
            </div>
            {verifiedSchool && (
              <label className="groups-check">
                <input name="school_only" type="checkbox" /> 인증한 학교 한정
                모집만
              </label>
            )}
            {categoryCatalog.failure && (
              <p role="status">
                {categoryCatalog.failure}{' '}
                <button type="button" onClick={categoryCatalog.refresh}>
                  분야 다시 불러오기
                </button>
              </p>
            )}
            <details className="groups-extra-filters">
              <summary>상세 검색</summary>
              <div className="groups-search">
                <label>
                  검색 시작일
                  <input name="starts_on" type="date" />
                </label>
                <label>
                  검색 종료일
                  <input name="ends_on" type="date" />
                </label>
                <label>
                  장소
                  <input name="venue" type="search" maxLength={160} />
                </label>
                <label>
                  최대 참가비 (원)
                  <input name="max_fee" type="number" min={0} max={10000000} />
                </label>
                <label>
                  필요한 자리 (명)
                  <input name="min_seats" type="number" min={1} max={200} />
                </label>
                {kind === 'meetup' && (
                  <label className="groups-check">
                    <input name="recurring_only" type="checkbox" /> 정기 모임만
                  </label>
                )}
              </div>
            </details>
            {searchError && <p role="alert">{searchError}</p>}
            <button type="submit">검색</button>
          </form>
          <div className="core-panel">
            <ReportList
              key={kind + '-' + state.status + '-' + revision}
              title="모집 목록"
              empty="조건에 맞는 모집이 없습니다."
              load={load}
            >
              {(group) => (
                <>
                  <Link
                    className="core-post-link"
                    to={groupPath(group.id, group.kind)}
                  >
                    {group.title}
                  </Link>
                  <GroupFacts group={group} />
                </>
              )}
            </ReportList>
          </div>
        </>
      )}
    </article>
  );
}
