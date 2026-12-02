import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/useAuth';
import { ActionForm } from '../auth/ActionForm';
import {
  formats,
  groupListPath,
  groupPath,
  saveGroup,
  type Group,
} from './api';

import { useGroupCategories } from './categories';

function localDate(value: string) {
  return new Date(Date.parse(value) + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
}

export function GroupForm({
  kind,
  group,
  canUseSchool,
  onSaved,
}: {
  kind: string;
  group?: Group;
  canUseSchool: boolean;
  onSaved: (id: string) => void;
}) {
  const { items, failure, refresh } = useGroupCategories();
  const availableCategories = items?.filter(
    (category) => category.active || category.slug === group?.category,
  );
  if (failure)
    return (
      <p role="alert">
        {failure}{' '}
        <button type="button" onClick={refresh}>
          다시 불러오기
        </button>
      </p>
    );
  if (!availableCategories)
    return <p role="status">활동 분야를 불러오는 중입니다.</p>;
  if (!availableCategories.length)
    return <p>등록 가능한 활동 분야가 없습니다.</p>;
  const defaultCategory =
    group?.category ??
    availableCategories.find((category) => category.slug === 'sports')?.slug ??
    availableCategories[0].slug;
  return (
    <section
      className="core-panel core-form groups-form"
      aria-label="모집 작성"
    >
      <ActionForm
        label={group ? '변경 저장' : '모집 등록'}
        submit={async (form) => {
          onSaved(await saveGroup(form, group));
        }}
      >
        <input type="hidden" name="kind" value={kind} />
        <label>
          제목
          <input
            name="title"
            required
            maxLength={100}
            defaultValue={group?.title}
          />
        </label>
        <label>
          모집 소개
          <textarea
            name="description"
            rows={4}
            required
            maxLength={2000}
            defaultValue={group?.description}
          />
        </label>
        <label>
          활동 분야
          <select name="category" defaultValue={defaultCategory}>
            {availableCategories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.label}
                {category.active ? '' : ' (비활성)'}
              </option>
            ))}
          </select>
        </label>
        <label>
          모임 시간 (한국 시간)
          <input
            type="datetime-local"
            name="starts_at"
            required
            defaultValue={group ? localDate(group.starts_at) : undefined}
          />
        </label>
        <label>
          참여 방식
          <select name="format" defaultValue={group?.format ?? 'offline'}>
            {Object.entries(formats).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {!group && kind === 'meetup' && (
          <label>
            반복 일정
            <select name="occurrences" defaultValue="1">
              <option value="1">한 번만</option>
              <option value="2">매주 같은 시간 · 총 2회</option>
              <option value="4">매주 같은 시간 · 총 4회</option>
              <option value="8">매주 같은 시간 · 총 8회</option>
            </select>
          </label>
        )}
        <label>
          장소 또는 온라인 플랫폼
          <input
            name="venue"
            required
            maxLength={160}
            defaultValue={group?.venue}
          />
        </label>
        <label>
          모집 인원 (주최자 제외)
          <input
            name="capacity"
            type="number"
            min={group?.approved_seats || 1}
            max={200}
            required
            defaultValue={group?.capacity ?? 4}
          />
        </label>
        <label>
          예상 참가비 (원)
          <input
            name="fee_krw"
            type="number"
            min={0}
            max={10000000}
            required
            defaultValue={group?.fee_krw ?? 0}
          />
        </label>
        <label>
          주최 팀 이름
          <input
            name="party_name"
            maxLength={100}
            required={kind === 'match'}
            defaultValue={group?.party_name ?? ''}
          />
        </label>
        {!group && canUseSchool && (
          <label className="groups-check">
            <input name="school_only" type="checkbox" /> 인증된 같은 학교
            회원에게만 공개
          </label>
        )}
      </ActionForm>
    </section>
  );
}

export function GroupCreatePage({ kind }: { kind: 'meetup' | 'match' }) {
  const { state, refresh } = useAuth();
  const navigate = useNavigate();
  return (
    <article className="core-page">
      <Link to={groupListPath(kind)}>← 모집 목록</Link>
      <h1>{kind === 'match' ? '대결 모집하기' : '모임 만들기'}</h1>
      {state.status === 'ready' && (
        <GroupForm
          kind={kind}
          canUseSchool={Boolean(state.account.verifiedUniversityId)}
          onSaved={(id) => navigate(groupPath(id, kind), { replace: true })}
        />
      )}
      {state.status === 'signed-out' && (
        <p>
          모집을 등록하려면 <Link to="/me">로그인</Link>해 주세요.
        </p>
      )}
      {state.status === 'loading' && (
        <p role="status">계정을 확인하는 중입니다.</p>
      )}
      {state.status === 'unconfigured' && (
        <p role="status">계정 서비스 연결 후 모집을 등록할 수 있습니다.</p>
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
