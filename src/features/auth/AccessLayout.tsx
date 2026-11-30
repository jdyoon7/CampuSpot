import type { PropsWithChildren } from 'react';
import { GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';

export function AccessLayout({
  title,
  description,
  children,
}: PropsWithChildren<{ title: string; description: string }>) {
  return (
    <article className="account account-access">
      <div className="account-access-panel">
        <div className="account-access-inner">
          <Link className="account-brand" to="/" aria-label="CampuSpot 홈">
            <span>
              <GraduationCap size={23} aria-hidden="true" />
            </span>
            CampuSpot
          </Link>
          <header className="account-access-heading">
            <h1>{title}</h1>
            <p>{description}</p>
          </header>
          {children}
        </div>
      </div>
      <div className="account-access-photo" aria-hidden="true" />
    </article>
  );
}
