import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorFor } from '../../shared/auth/account';
import { useAuth } from '../../shared/auth/useAuth';
import { ActionForm } from '../auth/ActionForm';
import { ReportList } from '../discounts/components/ReportList';
import {
  applyToGroup,
  changeApplication,
  getGroup,
  getMyApplication,
  groupListPath,
  groupState,
  listApplications,
  setGroupStatus,
  statusLabels,
  type Group,
} from './api';
import { GroupForm } from './GroupForm';
import { GroupFacts } from './GroupsPage';
import { GroupSeries } from './GroupSeries';
import { MatchResult } from '../matches/MatchResult';
import { MatchSchedule } from '../matches/MatchSchedule';
import { useGroupRealtime } from './notifications';

type Changed = (message: string) => void;
type Pending = NonNullable<Awaited<ReturnType<typeof getMyApplication>>>;

function ApplicantPanel({
  group,
  userId,
  onChanged,
}: {
  group: Group;
  userId: string;
  onChanged: Changed;
}) {
  const [application, setApplication] = useState<Pending | null>();
  const [failure, setFailure] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void getMyApplication(group.id, userId).then(
      (data) => {
        if (active) setApplication(data);
      },
      (error) => {
        if (active) setFailure(errorFor(error).message);
      },
    );
    return () => {
      active = false;
    };
  }, [group.id, retry, userId]);
  const remaining = group.capacity - group.approved_seats;
  const matchStarted =
    group.kind === 'match' &&
    group.status !== 'canceled' &&
    Date.parse(group.starts_at) <= Date.now();
  const beforeStart =
    Date.parse(group.starts_at) > Date.now() && group.status !== 'canceled';
  return (
    <section className="core-panel core-stack groups-form core-form">
      <h2>참가 신청</h2>
      {failure ? (
        <div role="alert">
          {failure}{' '}
          <button
            type="button"
            onClick={() => {
              setFailure('');
              setRetry((value) => value + 1);
            }}
          >
            다시 확인
          </button>
        </div>
      ) : application === undefined ? (
        <p role="status">신청 상태를 확인하는 중입니다.</p>
      ) : (
        <>
          {application && (
            <p>
              내 신청 상태 · {statusLabels[application.status]} (
              {application.party_size}명)
            </p>
          )}
          {group.kind === 'match' && application?.status === 'approved' && (
            <MatchSchedule
              applicationId={application.id}
              userId={userId}
              canPropose={
                beforeStart && group.approved_seats === application.party_size
              }
              onChanged={onChanged}
            />
          )}
          {matchStarted && application?.status === 'approved' && (
            <MatchResult applicationId={application.id} side="away" />
          )}
          {application &&
            beforeStart &&
            ['pending', 'approved'].includes(application.status) && (
              <ActionForm
                label="참가 신청 취소"
                submit={async () => {
                  await changeApplication(
                    group.id,
                    application.id,
                    'withdrawn',
                  );
                  onChanged('참가 신청을 취소했습니다.');
                }}
              />
            )}
          {(!application || application.status === 'withdrawn') &&
            (groupState(group) === '모집 중' ? (
              <ActionForm
                label="참가 신청하기"
                submit={async (form) => {
                  await applyToGroup(group.id, form);
                  onChanged('참가를 신청했습니다.');
                }}
              >
                <label>
                  참가 인원
                  <input
                    name="party_size"
                    type="number"
                    min={1}
                    max={remaining}
                    defaultValue={1}
                    required
                  />
                </label>
                <label>
                  신청 팀 이름
                  <input
                    name="party_name"
                    maxLength={100}
                    required={group.kind === 'match'}
                  />
                </label>
                {group.kind !== 'match' && (
                  <small>두 명 이상이면 팀 이름을 입력해 주세요.</small>
                )}
                <label>
                  모집자에게 보낼 말
                  <textarea name="message" rows={3} maxLength={500} />
                </label>
              </ActionForm>
            ) : (
              <p>현재 신청할 수 있는 자리가 없습니다.</p>
            ))}
        </>
      )}
    </section>
  );
}

function HostPanel({
  group,
  version,
  onChanged,
}: {
  group: Group;
  version: number;
  onChanged: Changed;
}) {
  const [editing, setEditing] = useState(false);
  const load = useCallback(
    (page: number) => listApplications(group.id, page),
    [group.id],
  );
  const canManage =
    group.status !== 'canceled' && Date.parse(group.starts_at) > Date.now();
  return (
    <>
      <section className="core-panel core-stack groups-form core-form">
        <h2>내 모집 관리</h2>
        {canManage && (
          <div className="core-actions">
            <button type="button" onClick={() => setEditing((value) => !value)}>
              {editing ? '수정 닫기' : '모집 내용 수정'}
            </button>
            <ActionForm
              label={
                group.status === 'closed' ? '모집 다시 열기' : '모집 마감하기'
              }
              submit={async () => {
                await setGroupStatus(
                  group.id,
                  group.status === 'closed' ? 'open' : 'closed',
                );
                onChanged('모집 상태를 변경했습니다.');
              }}
            />
            <details>
              <summary>모임 취소</summary>
              <p>취소한 모집은 다시 열 수 없습니다.</p>
              <ActionForm
                label="취소 확정"
                submit={async () => {
                  await setGroupStatus(group.id, 'canceled');
                  onChanged('모임을 취소했습니다.');
                }}
              />
            </details>
          </div>
        )}
        {editing && canManage && (
          <GroupForm
            key={group.updated_at}
            kind={group.kind}
            group={group}
            canUseSchool={false}
            onSaved={() => {
              setEditing(false);
              onChanged('모집 내용을 변경했습니다.');
            }}
          />
        )}
      </section>
      <div className="core-panel core-form">
        <ReportList
          key={version}
          title="참가 신청 목록"
          empty="받은 신청이 없습니다."
          load={load}
        >
          {(item) => (
            <>
              <strong>
                {item.profiles?.nickname ?? '회원'} · {item.party_size}명 ·{' '}
                {statusLabels[item.status]}
              </strong>
              {item.party_name && <p>신청 팀 {item.party_name}</p>}
              {item.message && <p className="core-copy">{item.message}</p>}
              {canManage && item.status === 'pending' && (
                <div className="core-actions">
                  {group.status === 'open' &&
                    item.party_size <=
                      group.capacity - group.approved_seats && (
                      <ActionForm
                        label="신청 승인"
                        submit={async () => {
                          await changeApplication(
                            group.id,
                            item.id,
                            'approved',
                          );
                          onChanged('참가를 승인했습니다.');
                        }}
                      />
                    )}
                  <ActionForm
                    label="신청 거절"
                    submit={async () => {
                      await changeApplication(group.id, item.id, 'rejected');
                      onChanged('참가를 거절했습니다.');
                    }}
                  />
                </div>
              )}
              {group.kind === 'match' &&
                group.status !== 'canceled' &&
                Date.parse(group.starts_at) <= Date.now() &&
                item.status === 'approved' && (
                  <MatchResult applicationId={item.id} side="host" />
                )}
              {group.kind === 'match' && item.status === 'approved' && (
                <MatchSchedule
                  applicationId={item.id}
                  userId={group.organizer_id}
                  canPropose={
                    canManage && group.approved_seats === item.party_size
                  }
                  onChanged={onChanged}
                />
              )}
              {canManage && item.status === 'approved' && (
                <details>
                  <summary>참가 해제</summary>
                  <ActionForm
                    label="참가 해제 확정"
                    submit={async () => {
                      await changeApplication(group.id, item.id, 'removed');
                      onChanged('참가를 해제했습니다.');
                    }}
                  />
                </details>
              )}
            </>
          )}
        </ReportList>
      </div>
    </>
  );
}

export function GroupDetailPage({ kind }: { kind: 'meetup' | 'match' }) {
  const { groupId = '' } = useParams();
  const { state } = useAuth();
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<{
    key: string;
    group: Group | null;
    failure?: string;
  }>();
  const userId = state.status === 'ready' ? state.user.id : undefined;
  const status = state.status;
  const update = useCallback(
    (changedGroupId?: string) => {
      if (!changedGroupId || changedGroupId === groupId)
        setVersion((value) => value + 1);
    },
    [groupId],
  );
  useGroupRealtime(userId, update, false);
  const verified =
    state.status === 'ready' ? state.account.verifiedUniversityId : null;
  const visibilityKey = [groupId, status, userId, verified].join(':');
  useEffect(() => {
    if (status === 'unconfigured' || status === 'loading') return;
    let active = true;
    void getGroup(groupId).then(
      (data) => {
        if (active) setResult({ key: visibilityKey, group: data });
      },
      (error) => {
        if (active)
          setResult({
            key: visibilityKey,
            group: null,
            failure: errorFor(error).message,
          });
      },
    );
    return () => {
      active = false;
    };
  }, [groupId, status, visibilityKey, version]);

  function change(message: string) {
    setNotice(message);
    setVersion((value) => value + 1);
  }
  const current = result?.key === visibilityKey ? result : undefined;
  const group = current?.group?.kind === kind ? current.group : null;
  return (
    <article className="core-page">
      <Link to={groupListPath(kind)}>← 모집 목록</Link>
      {status === 'unconfigured' ? (
        <p role="status">서비스 연결 후 모집을 볼 수 있어요.</p>
      ) : !current ? (
        <p role="status">모집을 불러오는 중입니다.</p>
      ) : current.failure ? (
        <div role="alert">
          {current.failure}{' '}
          <button type="button" onClick={() => change('')}>
            다시 확인
          </button>
        </div>
      ) : !group ? (
        <p>현재 볼 수 없는 모집입니다.</p>
      ) : (
        <>
          <section className="core-panel core-stack">
            <h1>{group.title}</h1>
            <GroupFacts group={group} />
            <p className="core-copy">{group.description}</p>
            <div className="core-actions">
              <button type="button" onClick={() => change('')}>
                모집 상태 새로고침
              </button>
            </div>
          </section>
          {group.series_id && (
            <GroupSeries
              key={group.series_id + version}
              seriesId={group.series_id}
              activeId={group.id}
            />
          )}
          {notice && <p role="status">{notice}</p>}
          {userId === group.organizer_id ? (
            <HostPanel group={group} version={version} onChanged={change} />
          ) : userId ? (
            <ApplicantPanel
              key={group.id + userId + version}
              group={group}
              userId={userId}
              onChanged={change}
            />
          ) : (
            status === 'signed-out' && (
              <p>
                참가하려면 <Link to="/me">로그인</Link>해 주세요.
              </p>
            )
          )}
        </>
      )}
    </article>
  );
}
