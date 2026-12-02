import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/useAuth';
import { formatKoreanDate } from '../../shared/lib/date';
import { ActionForm } from '../auth/ActionForm';
import { ReportList } from '../discounts/components/ReportList';
import { groupPath } from './api';
import { GroupCategorySubscriptions } from './GroupCategorySubscriptions';
import {
  listGroupNotifications,
  markGroupNotificationRead,
  useGroupRealtime,
} from './notifications';

const labels: Record<string, string> = {
  application_received: '새 참가 신청',
  category_new: '관심 분야 새 모집',
  approved: '참가 승인',
  rejected: '참가 거절',
  removed: '참가 해제',
  withdrawn: '참가 신청 취소',
  schedule_changed: '일정·장소 변경',
  schedule_proposed: '대결 일정 제안',
  schedule_accepted: '대결 일정 수락',
  schedule_declined: '대결 일정 거절',
  schedule_withdrawn: '대결 일정 제안 철회',
  closed: '모집 마감',
  canceled: '모집 취소',
  reopened: '모집 재개',
  match_result: '경기 결과 등록',
};

function Notifications({ userId }: { userId: string }) {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useGroupRealtime(userId, refresh);
  const load = useCallback(
    (page: number) => listGroupNotifications(userId, page),
    [userId],
  );

  return (
    <section className="core-panel core-form core-stack">
      <div className="core-actions">
        <button type="button" onClick={refresh}>
          새로고침
        </button>
      </div>
      <ReportList
        title="모집과 신청 알림"
        empty="아직 알림이 없습니다."
        load={load}
        key={revision}
      >
        {(alert) => (
          <>
            <strong>
              {labels[alert.kind]} · {alert.read_at ? '읽음' : '안 읽음'}
            </strong>
            {alert.group_recruitments ? (
              <p>
                <Link
                  className="core-post-link"
                  to={groupPath(
                    alert.group_recruitments.id,
                    alert.group_recruitments.kind,
                  )}
                >
                  {alert.group_recruitments.title}
                </Link>
              </p>
            ) : (
              <p>현재 볼 수 없는 모집</p>
            )}
            <small>{formatKoreanDate(alert.created_at)}</small>
            {!alert.read_at && (
              <ActionForm
                label="읽음 처리"
                submit={async () => {
                  await markGroupNotificationRead(alert.id);
                  refresh();
                }}
              />
            )}
          </>
        )}
      </ReportList>
    </section>
  );
}

export function GroupNotificationsPage() {
  const { state, refresh } = useAuth();
  return (
    <article className="core-page">
      <Link to="/groups">← 모임·대결</Link>
      <h1>모임 알림</h1>
      {state.status === 'ready' && (
        <div className="core-stack" key={state.user.id}>
          <GroupCategorySubscriptions />
          <Notifications userId={state.user.id} />
        </div>
      )}
      {state.status === 'signed-out' && (
        <p>
          <Link to="/me">로그인</Link>하면 알림을 볼 수 있어요.
        </p>
      )}
      {state.status === 'loading' && (
        <p role="status">계정을 확인하는 중입니다.</p>
      )}
      {state.status === 'unconfigured' && (
        <p role="status">계정 서비스 연결 후 알림을 볼 수 있습니다.</p>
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
