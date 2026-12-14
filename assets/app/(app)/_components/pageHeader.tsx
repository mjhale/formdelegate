import type { ReactNode } from 'react';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { tagClasses, type TagTone } from './appStyles';

// The heading of a signed-in page, in the same style as the inbox and Forms:
// an optional back link, a display title, a short description and the
// page's actions.
export default function PageHeader({
  actions,
  back,
  description,
  title,
}: {
  actions?: ReactNode;
  back?: { href: string; label: string };
  description?: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3">
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="-mt-3 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-fd-slate no-underline hover:text-fd-navy"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            {back.label}
          </Link>
        )}
        <h1 className="font-display text-4xl font-medium tracking-tight [overflow-wrap:anywhere]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-[560px] text-fd-slate">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </header>
  );
}

export function Tag({
  children,
  className = '',
  tone = 'neutral',
}: {
  children: ReactNode;
  className?: string;
  tone?: TagTone;
}) {
  return <span className={`${tagClasses[tone]} ${className}`}>{children}</span>;
}
