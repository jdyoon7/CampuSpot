import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { type AuthState, useAuth } from '../../shared/auth/useAuth';
import { errorFor } from '../../shared/auth/account';
import { formatKoreanDate } from '../../shared/lib/date';
import { ActionForm } from '../auth/ActionForm';
import { canReview } from '../discounts/api/review';
import { ReportList } from '../discounts/components/ReportList';
import {
  addComment,
  getPost,
  hidePost,
  listComments,
  listPosts,
  removeComment,
  removePost,
  savePost,
} from './api';

type Ready = Extract<AuthState, { status: 'ready' }>;
type Post = NonNullable<Awaited<ReturnType<typeof getPost>>>;
const boardPath = '/community';

function PostForm({
  post,
  onSaved,
}: {
  post?: Post;
  onSaved: (id: string) => void;
}) {
  return (
    <section className="core-panel core-form">
      <h2>{post ? '게시글 수정' : '새 게시글'}</h2>
      <ActionForm
        label={post ? '수정 저장' : '게시글 등록'}
        submit={async (form) => {
          const id = await savePost(form, post?.id);
          onSaved(id);
        }}
      >
        <label>
          제목
          <input
            name="title"
            required
            maxLength={100}
            defaultValue={post?.title}
          />
        </label>
        <label>
          내용
          <textarea
            name="body"
            rows={5}
            required
            maxLength={3000}
            defaultValue={post?.body}
          />
        </label>
      </ActionForm>
    </section>
  );
}

function Board() {
  const navigate = useNavigate();
  const [writing, setWriting] = useState(false);
  return (
    <>
      <h1>자유게시판</h1>
      <div className="core-actions">
        <button type="button" onClick={() => setWriting((value) => !value)}>
          {writing ? '글쓰기 닫기' : '글쓰기'}
        </button>
      </div>
      {writing && <PostForm onSaved={(id) => navigate(boardPath + '/' + id)} />}
      <div className="core-panel">
        <ReportList
          title="게시글"
          empty="아직 게시글이 없습니다."
          load={listPosts}
        >
          {(post) => (
            <>
              <Link className="core-post-link" to={boardPath + '/' + post.id}>
                {post.title}
              </Link>
              <p className="core-meta">
                {post.profiles?.nickname} · {formatKoreanDate(post.created_at)}
              </p>
            </>
          )}
        </ReportList>
      </div>
    </>
  );
}

function Comments({ postId, userId }: { postId: string; userId: string }) {
  const [revision, setRevision] = useState(0);
  const load = useCallback(
    (page: number) => listComments(postId, page),
    [postId],
  );
  return (
    <section
      className="core-panel core-form core-stack"
      aria-label="댓글과 댓글 작성"
    >
      <ReportList
        title="댓글"
        empty="아직 댓글이 없습니다."
        load={load}
        key={revision}
      >
        {(comment) => (
          <>
            <strong>{comment.profiles?.nickname}</strong>
            <small> {formatKoreanDate(comment.created_at)}</small>
            <p className="core-copy">{comment.body}</p>
            {comment.author_id === userId && (
              <ActionForm
                label="댓글 삭제"
                submit={async () => {
                  await removeComment(comment.id);
                  setRevision((value) => value + 1);
                }}
              />
            )}
          </>
        )}
      </ReportList>
      <ActionForm
        label="댓글 등록"
        submit={async (form) => {
          await addComment(postId, form.get('body'));
          setRevision((value) => value + 1);
          return '댓글을 등록했습니다.';
        }}
      >
        <CommentInput key={revision} />
      </ActionForm>
    </section>
  );
}

function CommentInput() {
  return (
    <label>
      댓글 내용
      <textarea name="body" rows={3} required maxLength={1000} />
    </label>
  );
}

function PostDetail({ id, account }: { id: string; account: Ready }) {
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    { post: Post | null } | { error: string }
  >();
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    let active = true;
    void getPost(id).then(
      (post) => {
        if (active) setResult({ post });
      },
      (error) => {
        if (active) setResult({ error: errorFor(error).message });
      },
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const goBack = () => navigate(boardPath, { replace: true });
  return (
    <>
      <Link to={boardPath}>← 자유게시판</Link>
      {!result ? (
        <p role="status">게시글을 불러오는 중입니다.</p>
      ) : 'error' in result ? (
        <div role="alert">
          {result.error}{' '}
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            다시 불러오기
          </button>
        </div>
      ) : result.post ? (
        <>
          <section className="core-panel core-stack">
            <h1>{result.post.title}</h1>
            <p className="core-meta">
              {result.post.profiles?.nickname} ·{' '}
              {formatKoreanDate(result.post.created_at)}
            </p>
            <p className="core-copy">{result.post.body}</p>
            {result.post.author_id === account.user.id && (
              <div className="core-actions">
                <button
                  type="button"
                  onClick={() => setEditing((value) => !value)}
                >
                  {editing ? '수정 닫기' : '게시글 수정'}
                </button>
                <details className="core-form">
                  <summary>게시글 삭제</summary>
                  <p>게시글과 달린 댓글을 삭제합니다.</p>
                  <ActionForm
                    label="게시글 삭제 확인"
                    submit={async () => {
                      await removePost(id);
                      goBack();
                      return;
                    }}
                  />
                </details>
              </div>
            )}
            {canReview(account.account.roles) && (
              <details className="core-form">
                <summary>관리자 공개 중단</summary>
                <ActionForm
                  label="게시글 숨기기"
                  submit={async (form) => {
                    await hidePost(id, form.get('reason'));
                    goBack();
                  }}
                >
                  <label>
                    숨김 사유
                    <input name="reason" required maxLength={500} />
                  </label>
                </ActionForm>
              </details>
            )}
          </section>
          {editing && (
            <PostForm
              post={result.post}
              onSaved={() => {
                setEditing(false);
                setAttempt((value) => value + 1);
              }}
            />
          )}
          <Comments postId={id} userId={account.user.id} />
        </>
      ) : (
        <p>현재 볼 수 없는 게시글입니다.</p>
      )}
    </>
  );
}

export function CommunityPage() {
  const { state, refresh } = useAuth();
  const { postId } = useParams();
  return (
    <article className="core-page">
      {state.status === 'ready' ? (
        postId ? (
          <PostDetail
            id={postId}
            account={state}
            key={state.user.id + postId}
          />
        ) : (
          <Board key={state.user.id} />
        )
      ) : (
        <>
          <h1>자유게시판</h1>
          {state.status === 'signed-out' && (
            <p>
              <Link to="/me">로그인</Link>하면 게시글을 읽고 쓸 수 있어요.
            </p>
          )}
          {state.status === 'loading' && (
            <p role="status">계정 정보를 확인하는 중입니다.</p>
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
        </>
      )}
    </article>
  );
}
