import { useEffect, useState } from 'react';
import { errorFor } from '../../shared/auth/account';
import { ActionForm } from '../auth/ActionForm';
import {
  listCategorySubscriptions,
  setCategorySubscription,
  useGroupCategories,
} from './categories';

export function GroupCategorySubscriptions() {
  const { items, failure: catalogFailure, refresh } = useGroupCategories();
  const [selected, setSelected] = useState<string[]>();
  const [failure, setFailure] = useState('');
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void listCategorySubscriptions().then(
      (data) => {
        if (active) setSelected(data);
      },
      (error) => {
        if (active) setFailure(errorFor(error).message);
      },
    );
    return () => {
      active = false;
    };
  }, [revision]);

  async function save(slug: string, subscribed: boolean) {
    await setCategorySubscription(slug, subscribed);
    setRevision((value) => value + 1);
    setNotice(
      subscribed ? '관심 분야를 추가했습니다.' : '관심 분야를 해제했습니다.',
    );
  }

  const available = items?.filter(
    (item) => item.active && !selected?.includes(item.slug),
  );
  return (
    <details className="core-panel core-form groups-form core-stack">
      <summary>관심 분야 알림 설정</summary>
      <p>관심 분야의 새 모집이 올라오면 모임 알림에서 볼 수 있습니다.</p>
      {failure || catalogFailure ? (
        <p role="alert">
          {failure || catalogFailure}{' '}
          <button
            type="button"
            onClick={() => {
              setFailure('');
              setRevision((value) => value + 1);
              refresh();
            }}
          >
            다시 확인
          </button>
        </p>
      ) : !selected || !items ? (
        <p role="status">관심 분야를 확인하는 중입니다.</p>
      ) : (
        <div className="core-stack">
          {selected.length === 0 ? (
            <p>선택한 관심 분야가 없습니다.</p>
          ) : (
            <ul className="core-stack">
              {items
                .filter((item) => selected.includes(item.slug))
                .map((item) => (
                  <li key={item.id} className="core-actions">
                    <strong>
                      {item.label}
                      {item.active ? '' : ' (비활성)'}
                    </strong>
                    <ActionForm
                      label={item.label + ' 알림 해제'}
                      submit={() => save(item.slug, false)}
                    />
                  </li>
                ))}
            </ul>
          )}
          {available && available.length > 0 && (
            <ActionForm
              key={selected.length}
              label="관심 분야 추가"
              submit={(form) => save(String(form.get('slug')), true)}
            >
              <label>
                관심 활동 분야
                <select name="slug" required defaultValue="">
                  <option value="" disabled>
                    분야를 선택하세요
                  </option>
                  {available.map((item) => (
                    <option value={item.slug} key={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </ActionForm>
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </details>
  );
}
