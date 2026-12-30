import { Inbox } from 'lucide-react';

import { ButtonLink } from './button';

export default function EmptyState({
  children,
  title,
  description,
  href,
  action,
}: {
  children?: React.ReactNode;
  title: string;
  description: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center px-5 py-10 text-center">
      <span className="mb-4 rounded-full bg-fd-cream p-3 text-brand">
        <Inbox size={22} aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold text-fd-navy">{title}</h3>
      <p className="mt-2 max-w-sm [overflow-wrap:anywhere] text-sm leading-relaxed text-fd-slate">
        {description}
      </p>
      {children}
      {href && action && (
        <ButtonLink href={href} className="mt-5">
          {action}
        </ButtonLink>
      )}
    </div>
  );
}
