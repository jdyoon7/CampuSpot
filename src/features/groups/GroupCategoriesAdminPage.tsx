import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/useAuth';
import { ActionForm } from '../auth/ActionForm';
import { canReview } from '../discounts/api/review';
import {
  saveCategory,
  useGroupCategories,
  type GroupCategory,
} from './categories';

function CategoryForm({
  category,
  onSaved,
}: {
  category?: GroupCategory;
  onSaved: () => void;
}) {
  return (
    <ActionForm
      label={category ? '분야 변경 저장' : '활동 분야 추가'}
      submit={async (data) => {
        await saveCategory(data, category);
        onSaved();
      }}
    >
      {!category && (
        <label>
          영문 식별자
          <input
            name="slug"
            minLength={2}
            maxLength={40}
            autoCapitalize="none"
            required
          />
        </label>
      )}
      <label>
        분야 이름
        <input
          name="label"
          maxLength={40}
          required
          defaultValue={category?.label}
        />
      </label>
      <label className="groups-check">
        <input
          type="checkbox"
          name="active"
          defaultChecked={category?.active ?? true}
        />{' '}
        새 모집에서 선택 가능
      </label>
    </ActionForm>
  );
}

function CategoryManagement() {
  const { items, failure, refresh } = useGroupCategories();
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');

  function saved(message: string) {
    setNotice(message);
    refresh();
  }

  return (
    <>
      <section className="core-panel core-form">
        <h2>새 활동 분야</h2>
        <p>
          영문 식별자는 추가 후 유지됩니다. 예를 들어 탁구에는 table-tennis를
          사용할 수 있어요.
        </p>
        <CategoryForm
          key={version}
          onSaved={() => {
            saved('활동 분야를 추가했습니다.');
            setVersion((value) => value + 1);
          }}
        />
      </section>
      {notice && <p role="status">{notice}</p>}
      <section className="core-panel core-form core-stack">
        <h2>등록된 활동 분야</h2>
        <p>
          비활성으로 바꿔도 해당 분야에 올라온 모집과 신청은 그대로 이용할 수
          있습니다.
        </p>
        <div className="core-actions">
          <button type="button" onClick={refresh}>
            목록 새로고침
          </button>
        </div>
        {failure ? (
          <p role="alert">{failure}</p>
        ) : !items ? (
          <p role="status">활동 분야를 불러오는 중입니다.</p>
        ) : items.length === 0 ? (
          <p>등록된 활동 분야가 없습니다.</p>
        ) : (
          <ul className="core-stack">
            {items.map((category) => (
              <li key={category.id}>
                <details>
                  <summary>
                    {category.label} · {category.active ? '사용 중' : '비활성'}
                  </summary>
                  <p>{category.slug}</p>
                  <CategoryForm
                    key={category.updated_at}
                    category={category}
                    onSaved={() => saved('활동 분야를 변경했습니다.')}
                  />
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function GroupCategoriesAdminPage() {
  const { state, refresh } = useAuth();
  return (
    <article className="core-page">
      <Link to="/admin">← 관리자</Link>
      <h1>모임 활동 분야 관리</h1>
      {state.status === 'ready' &&
        (canReview(state.account.roles) ? (
          <CategoryManagement key={state.user.id} />
        ) : (
          <p>관리자 권한이 필요합니다.</p>
        ))}
      {state.status === 'signed-out' && (
        <p>
          관리자 계정으로 <Link to="/me">로그인</Link>해 주세요.
        </p>
      )}
      {state.status === 'loading' && (
        <p role="status">권한을 확인하는 중입니다.</p>
      )}
      {state.status === 'unconfigured' && (
        <p role="status">계정 서비스 연결 후 이용할 수 있습니다.</p>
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
