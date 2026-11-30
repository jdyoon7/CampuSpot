import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BadgePercent,
  CalendarDays,
  MessageSquare,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../../shared/lib/supabase';
import type { Database } from '../../shared/types/database.generated';
import { offerPath } from '../discounts/api/detail';

const sections = [
  {
    to: '/groups',
    title: '모임·대결',
    description: '함께할 사람 찾기',
    Icon: Users,
  },
  {
    to: '/events',
    title: '행사·장소',
    description: '학교 행사 둘러보기',
    Icon: CalendarDays,
  },
  {
    to: '/discounts',
    title: '할인·혜택',
    description: '학생 혜택과 쿠폰 찾기',
    Icon: BadgePercent,
  },
  {
    to: '/community',
    title: '자유게시판',
    description: '게시글과 댓글 보기',
    Icon: MessageSquare,
  },
];
type Offers =
  Database['public']['Functions']['list_published_discounts']['Returns'];

function RecentOffers() {
  const [offers, setOffers] = useState<Offers>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const db = supabase;
    if (!db) return;
    let active = true;
    void db
      .rpc('list_published_discounts', { p_limit: 3 })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setFailed(true);
        else setOffers(data);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return (
    <section className="core-panel" aria-labelledby="home-recent-offers">
      <div className="core-section-heading">
        <h2 id="home-recent-offers">최근 공개 혜택</h2>
        <Link to="/discounts">
          전체 혜택 보기 <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {!supabase ? (
        <p role="status">혜택 서비스 연결 후 최근 혜택을 볼 수 있습니다.</p>
      ) : failed ? (
        <div role="alert">
          혜택을 불러오지 못했습니다.{' '}
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            다시 불러오기
          </button>
        </div>
      ) : !offers ? (
        <p role="status">최근 혜택을 불러오는 중입니다.</p>
      ) : offers.length === 0 ? (
        <p>아직 공개된 혜택이 없습니다.</p>
      ) : (
        <ul className="core-offers">
          {offers.map((offer) => (
            <li key={offer.id}>
              <Link to={offerPath(offer.id)}>{offer.store_name}</Link>
              <p>{offer.details}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function HomePage() {
  return (
    <article className="core-page">
      <header className="core-home-intro">
        <h1>CampuSpot</h1>
        <p>같이할 사람, 가볼 행사, 놓치기 아까운 학생 혜택을 찾아보세요.</p>
      </header>
      <section aria-label="서비스 바로가기" className="core-grid">
        {sections.map(({ to, title, description, Icon }) => (
          <Link className="core-tile" to={to} key={to}>
            <Icon size={24} aria-hidden="true" />
            <strong>{title}</strong>
            <span>{description}</span>
          </Link>
        ))}
      </section>
      <RecentOffers />
    </article>
  );
}
