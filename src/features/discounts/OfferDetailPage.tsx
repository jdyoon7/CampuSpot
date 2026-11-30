import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorFor } from '../../shared/auth/account';
import { useAuth } from '../../shared/auth/useAuth';
import { formatKoreanDate } from '../../shared/lib/date';
import { supabase } from '../../shared/lib/supabase';
import { withBookmarkStatus } from './api/bookmarks';
import { getPublicOffer, offerPath } from './api/detail';
import { BookmarkButton } from './components/BookmarkButton';
import { CorrectionForm } from './components/CorrectionForm';
import { OfferDetails } from './components/OfferDetails';
import './discounts.css';

const weekdays = ['월', '화', '수', '목', '금', '토', '일'];
type Offer = NonNullable<Awaited<ReturnType<typeof getPublicOffer>>>;

function PublicOffer({ offer }: { offer: Offer }) {
  const { state } = useAuth();
  const userId = state.status === 'ready' ? state.user.id : undefined;
  const [bookmark, setBookmark] = useState<{
    userId: string;
    saved: boolean;
  }>();
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void withBookmarkStatus({ items: [offer], hasNext: false }, userId).then(
      ({ items }) => {
        if (active) setBookmark({ userId, saved: items[0].saved });
      },
      () => {
        if (active) setBookmark(undefined);
      },
    );
    return () => {
      active = false;
    };
  }, [offer, userId]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        new URL(offerPath(offer.id), window.location.origin).href,
      );
      setNotice('혜택 링크를 복사했습니다.');
    } catch {
      setNotice('링크를 복사하려면 브라우저 주소창을 사용해 주세요.');
    }
  }

  return (
    <>
      <h1>{offer.store_name}</h1>
      <OfferDetails offer={offer} />
      {offer.available_weekdays && (
        <p>
          이용 요일{' '}
          {weekdays
            .filter((_, i) => offer.available_weekdays?.includes(i + 1))
            .join(' · ')}
        </p>
      )}
      {offer.business_id && (
        <p>
          <Link to={'/discounts/business/' + offer.business_id}>
            매장 정보 · {offer.branch_name}
          </Link>
        </p>
      )}
      <small>{formatKoreanDate(offer.verified_at)} 검수</small>
      <div className="discount-utility-links">
        <button
          className="discount-bookmark"
          type="button"
          onClick={() => void copyLink()}
        >
          링크 복사
        </button>
        {bookmark && bookmark.userId === userId && (
          <BookmarkButton
            key={userId}
            offerId={offer.id}
            initialSaved={bookmark.saved}
          />
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      <CorrectionForm offerId={offer.id} />
    </>
  );
}

function OfferContent({ id }: { id: string }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    { offer: Offer | null } | { error: string }
  >();
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void getPublicOffer(id).then(
      (offer) => {
        if (active) setResult({ offer });
      },
      (error) => {
        if (active) setResult({ error: errorFor(error).message });
      },
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  if (result && 'offer' in result && result.offer)
    return <PublicOffer offer={result.offer} />;
  return (
    <>
      <h1>혜택 상세</h1>
      {!supabase ? (
        <p role="status">혜택 서비스 연결 후 상세 정보를 볼 수 있습니다.</p>
      ) : !result ? (
        <p role="status">혜택을 불러오는 중입니다.</p>
      ) : 'error' in result ? (
        <div role="alert">
          {result.error}{' '}
          <button
            type="button"
            onClick={() => {
              setResult(undefined);
              setAttempt((value) => value + 1);
            }}
          >
            다시 불러오기
          </button>
        </div>
      ) : (
        <p>종료되었거나 현재 공개 중인 혜택이 아닙니다.</p>
      )}
    </>
  );
}

export function OfferDetailPage() {
  const { offerId = '' } = useParams();
  return (
    <article className="discounts-page">
      <header>
        <Link to="/discounts">← 할인·혜택</Link>
      </header>
      <OfferContent key={offerId} id={offerId} />
    </article>
  );
}
