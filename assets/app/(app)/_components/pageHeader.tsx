import type { ReactNode } from 'react';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { monoTypeClass, tagClasses, type TagTone } from './appStyles';

// The heading every signed-in page opens with: an optional back link, a brick
// mono eyebrow, a 34px title, a short description and the page's actions.
export default function PageHeader({
  actions,
  back,
  description,
  eyebrow,
  title,
}: {
  actions?: ReactNode;
  back?: { href: string; label: string };
  description?: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-7 gap-y-4">
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className={`${monoTypeClass} -mt-3 mb-1 inline-flex min-h-11 items-center gap-1.5 text-xs tracking-[0.08em] text-fd-slate no-underline hover:text-brand`}
          >
            <ArrowLeft aria-hidden="true" className="size-3" />
            {back.label}
          </Link>
        )}
        {eyebrow && (
          <p
            className={`${monoTypeClass} min-h-[18px] text-xs tracking-[0.1em] text-brand`}
          >
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1.5 text-[34px] font-semibold leading-[1.05] tracking-[-0.04em] [overflow-wrap:anywhere] app-rail:text-[30px]">
          {title}
        </h1>
        {description && (
          <p className="mt-2.5 max-w-[560px] text-base text-fd-slate">
            {description}
          </p>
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
