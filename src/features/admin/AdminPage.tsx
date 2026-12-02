import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/useAuth';
import { canReview } from '../discounts/api/review';

const tasks = [
  {
    title: '모임 활동 분야 관리',
    description: '모임과 단체 대결에 쓰는 활동 분야 추가·수정',
    to: '/groups/categories',
  },
  {
    title: '커뮤니티 게시글 관리',
    description: '게시글을 확인하고 필요한 경우 공개 중단',
    to: '/community',
  },
  {
    title: '혜택 제보 검수',
    description: '신규 혜택과 정정 제보 승인·반려',
    to: '/discounts/review',
  },
  {
    title: '매장 운영자 검수',
    description: '지점별 운영 권한 신청과 해제',
    to: '/discounts/review/operators',
  },
  {
    title: '매장 할인 일정 검수',
    description: '할인 기간과 이용 시간 변경 요청',
    to: '/discounts/review/schedules',
  },
  {
    title: '제보 포인트 검수',
    description: '제보 적립 내역과 보상 회수',
    to: '/discounts/review/points',
  },
  {
    title: '매장·지점 등록',
    description: '공식 출처가 있는 지점 등록',
    to: '/discounts/business/new',
  },
];

export function AdminPage() {
  const { state, refresh } = useAuth();
  return (
    <article className="core-page">
      <header>
        <h1>관리자</h1>
      </header>
      {state.status === 'ready' &&
        (canReview(state.account.roles) ? (
          <section className="core-grid" aria-label="관리 작업">
            {tasks.map((task) => (
              <Link to={task.to} className="core-tile" key={task.to}>
                <strong>{task.title}</strong>
                <span>{task.description}</span>
              </Link>
            ))}
          </section>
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
        <div role="alert">
          {state.error.message}{' '}
          <button type="button" onClick={refresh}>
            다시 확인
          </button>
        </div>
      )}
    </article>
  );
}
