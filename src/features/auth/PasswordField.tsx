import { useId, useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';

export function PasswordField({
  label = '비밀번호',
  autoComplete,
  minLength,
  hint,
}: {
  label?: string;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
  hint?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;
  return (
    <div className="account-access-field">
      <label htmlFor={id}>{label}</label>
      <div className="account-access-input">
        <LockKeyhole size={18} aria-hidden="true" />
        <input
          id={id}
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          minLength={minLength}
          aria-describedby={hint ? id + '-hint' : undefined}
          required
        />
        <button
          type="button"
          className="account-password-toggle"
          aria-label={visible ? '비밀번호 숨기기' : '비밀번호 표시'}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          <VisibilityIcon size={19} aria-hidden="true" />
        </button>
      </div>
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>
  );
}
