'use client';

import { CircleAlert, RefreshCw } from 'lucide-react';
import { useTransition } from 'react';

import { Button as ActionButton, ButtonLink } from './button';

export default function ErrorState({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <section
      role="alert"
      className="mx-auto w-full max-w-2xl rounded-[18px] border border-fd-sand bg-white px-6 py-10 sm:p-12"
    >
      <div className="mb-5 inline-flex rounded-full bg-fd-cream p-3 text-brand">
        <CircleAlert size={24} aria-hidden="true" />
      </div>
      <h2 className="text-xl font-semibold text-fd-navy">
        We couldn’t load this page
      </h2>
      <p className="mt-3 max-w-lg text-sm leading-relaxed text-fd-slate">
        Try loading it again. If the problem continues, contact support for
        help.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <ActionButton
          type="button"
          variant={'primary'}
          disabled={pending}
          onClick={() => startTransition(() => retry())}
        >
          <RefreshCw size={16} aria-hidden="true" />
          {pending ? 'Trying again…' : 'Try again'}
        </ActionButton>
        <ButtonLink href="/submissions">Back to inbox</ButtonLink>
        <ButtonLink href="/support">Contact support</ButtonLink>
      </div>
    </section>
  );
}
