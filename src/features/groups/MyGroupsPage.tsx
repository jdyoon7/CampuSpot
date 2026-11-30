import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/useAuth';
import { ReportList } from '../discounts/components/ReportList';
import {
  groupPath,
  listOwnedGroups,
  listOwnApplications,
  statusLabels,
} from './api';
import { GroupFacts } from './GroupsPage';

function MemberGroups({ userId }: { userId: string }) {
  const owned = useCallback(
    (page: number) => listOwnedGroups(userId, page),
    [userId],
  );
  const applied = useCallback(
    (page: number) => listOwnApplications(userId, page),
    [userId],
  );
  return (
    <>
      <div className="core-panel">
        <ReportList
          title="내가 연 모임·대결"
          empty="등록한 모집이 없습니다."
          load={owned}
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
      <div className="core-panel">
        <ReportList
          title="내 참가 신청"
          empty="참가를 신청한 모집이 없습니다."
          load={applied}
        >
          {(item) => (
            <>
              {item.group_recruitments ? (
                <Link
                  className="core-post-link"
                  to={groupPath(
                    item.group_recruitments.id,
                    item.group_recruitments.kind,
                  )}
                >
                  {item.group_recruitments.title}
                </Link>
              ) : (
                <strong>현재 볼 수 없는 모집</strong>
              )}
              <p>
                {item.group_recruitments?.status === 'canceled'
                  ? '모집 취소됨'
                  : statusLabels[item.status]}{' '}
                · {item.party_size}명
              </p>
            </>
          )}
        </ReportList>
      </div>
    </>
  );
}

export function MyGroupsPage() {
  const { state, refresh } = useAuth();
  return (
    <article className="core-page">
      <Link to="/groups">← 모임·대결</Link>
      <h1>내 모임·대결</h1>
      {state.status === 'ready' && (
        <Link to="/groups/notifications">모임 알림</Link>
      )}
      {state.status === 'ready' && (
        <MemberGroups key={state.user.id} userId={state.user.id} />
      )}
      {state.status === 'signed-out' && (
        <p>
          <Link to="/me">로그인</Link>하면 모집과 신청 내역을 확인할 수
          있습니다.
        </p>
      )}
      {state.status === 'loading' && (
        <p role="status">계정을 확인하는 중입니다.</p>
      )}
      {state.status === 'unconfigured' && (
        <p role="status">계정 서비스 연결 후 모임 내역을 볼 수 있습니다.</p>
      )}
      {state.status === 'error' && (
        <p role="alert">
          {state.error.message}{' '}
          <button type="button" onClick={refresh}>
            다시 확인
          </button>
        </p>
      )}
    </article>
  );
}
