import { useState } from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { AccountError, client } from '../../shared/auth/account';
import { AccessLayout } from './AccessLayout';
import { ActionForm } from './ActionForm';
import { PasswordField } from './PasswordField';

const copy = {
  login: {
    title: '로그인',
    description: '이메일과 비밀번호로 로그인하세요.',
    submit: '로그인',
  },
  signup: {
    title: '회원가입',
    description: '가입 확인 메일을 받을 수 있는 이메일을 입력하세요.',
    submit: '회원가입',
  },
  recovery: {
    title: '비밀번호 찾기',
    description: '가입한 이메일로 비밀번호 재설정 링크를 보내드려요.',
    submit: '복구 메일 받기',
  },
  resend: {
    title: '가입 확인 메일 재발송',
    description: '가입할 때 사용한 이메일을 입력하세요.',
    submit: '확인 메일 다시 받기',
  },
} as const;

export function EmailAccess() {
  const [params, setParams] = useSearchParams();
  const [emailValue, setEmailValue] = useState('');
  const requestedMode = params.get('mode');
  const mode =
    requestedMode === 'signup' ||
    requestedMode === 'recovery' ||
    requestedMode === 'resend'
      ? requestedMode
      : 'login';
  const screen = copy[mode];
  function show(nextMode: keyof typeof copy) {
    setParams(nextMode === 'login' ? {} : { mode: nextMode });
  }
  async function submit(data: FormData) {
    const email = z.email().safeParse(String(data.get('email')).trim());
    if (!email.success)
      throw new AccountError('email', '이메일 주소를 확인하세요.');
    const password = String(data.get('password') ?? '');
    const auth = client().auth;
    if (mode === 'recovery') {
      const { error } = await auth.resetPasswordForEmail(email.data, {
        redirectTo: location.origin + '/me/reset',
      });
      if (error) throw mailError(error.status);
      return '가입한 주소라면 복구 메일이 도착합니다. 받은 편지함과 스팸함을 확인해 주세요.';
    }
    if (mode === 'resend') {
      const { error } = await auth.resend({
        type: 'signup',
        email: email.data,
        options: { emailRedirectTo: location.origin + '/me' },
      });
      if (error) throw mailError(error.status);
      return '아직 확인하지 않은 가입 주소라면 메일이 도착합니다. 받은 편지함과 스팸함을 확인해 주세요.';
    }
    if (mode === 'signup') {
      if (password.length < 8)
        throw new AccountError('password', '8자 이상 입력하세요.');
      const { error } = await auth.signUp({
        email: email.data,
        password,
        options: { emailRedirectTo: location.origin + '/me' },
      });
      if (error) throw mailError(error.status);
      return '받은 메일의 가입 확인 링크를 열어 주세요. 메일이 보이지 않으면 스팸함을 확인해 주세요.';
    }
    const { error } = await auth.signInWithPassword({
      email: email.data,
      password,
    });
    if (error?.code === 'email_not_confirmed')
      throw new AccountError(
        'email_not_confirmed',
        '가입 확인 메일의 링크를 먼저 열어 주세요.',
      );
    if (error?.status === 429)
      throw new AccountError(
        'rate_limited',
        '로그인 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
        true,
      );
    if (error)
      throw new AccountError(
        'login',
        '이메일·비밀번호와 가입 메일 인증 여부를 확인하세요.',
      );
  }
  return (
    <AccessLayout title={screen.title} description={screen.description}>
      <ActionForm key={mode} label={screen.submit} submit={submit}>
        <div className="account-access-field">
          <label htmlFor="account-email">이메일</label>
          <div className="account-access-input">
            <Mail size={18} aria-hidden="true" />
            <input
              id="account-email"
              type="email"
              name="email"
              autoComplete={mode === 'login' ? 'username' : 'email'}
              placeholder="name@example.com"
              autoCapitalize="none"
              spellCheck={false}
              value={emailValue}
              onChange={(event) => setEmailValue(event.target.value)}
              required
            />
          </div>
        </div>
        {(mode === 'login' || mode === 'signup') && (
          <PasswordField
            autoComplete={
              mode === 'signup' ? 'new-password' : 'current-password'
            }
            minLength={mode === 'signup' ? 8 : undefined}
            hint={mode === 'signup' ? '8자 이상 입력해 주세요.' : undefined}
          />
        )}
        {mode === 'login' && (
          <button
            type="button"
            className="account-forgot"
            onClick={() => show('recovery')}
          >
            비밀번호 찾기
          </button>
        )}
      </ActionForm>
      <div className="account-access-switch">
        {mode === 'login' ? (
          <>
            <span>CampuSpot이 처음인가요?</span>
            <button type="button" onClick={() => show('signup')}>
              회원가입
            </button>
          </>
        ) : (
          <button type="button" onClick={() => show('login')}>
            <ArrowLeft size={16} aria-hidden="true" /> 로그인
          </button>
        )}
      </div>
      {(mode === 'login' || mode === 'signup') && (
        <div className="account-access-switch">
          <button type="button" onClick={() => show('resend')}>
            가입 확인 메일 재발송
          </button>
        </div>
      )}
    </AccessLayout>
  );
}

function mailError(status?: number) {
  if (status === 429)
    return new AccountError(
      'rate_limited',
      '메일 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
      true,
    );
  return new AccountError(
    'mail_failed',
    '메일을 보내지 못했습니다. 이메일을 확인하고 잠시 후 다시 시도해 주세요.',
    true,
  );
}
