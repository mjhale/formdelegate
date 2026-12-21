'use client';

import clsx from 'clsx';
import { Check, Copy, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';

import { publicFormEndpoint } from 'utils/publicFormEndpoint';
import { aiInstructions, formOpeningTag } from './connectionInstructions';

const appearances = {
  plain:
    'min-h-11 gap-1.5 rounded-full px-2 font-medium text-fd-navy hover:text-brand',
  cream:
    'min-h-11 gap-2 rounded-full bg-fd-cream px-[18px] font-medium text-fd-navy hover:bg-white',
  outline:
    'min-h-11 gap-2 rounded-full border border-fd-sand bg-white px-4 font-medium text-fd-navy hover:bg-fd-cream',
};

export default function CopyToClipboardButton({
  appearance = 'plain',
  form,
  kind = 'endpoint',
}: {
  kind?: 'endpoint' | 'html' | 'ai';
  appearance?: keyof typeof appearances;
  form: { id: string; name: string };
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (status !== 'copied') return;
    const timeout = setTimeout(() => setStatus('idle'), 2500);
    return () => clearTimeout(timeout);
  }, [status]);

  const title = { html: 'HTML', ai: 'AI instructions', endpoint: 'endpoint' }[
    kind
  ];
  const label =
    kind === 'endpoint'
      ? appearance === 'cream'
        ? 'Copy URL'
        : 'Copy'
      : `Copy ${title}`;
  const text =
    kind === 'ai'
      ? aiInstructions(form)
      : kind === 'html'
        ? formOpeningTag(form.id)
        : publicFormEndpoint(form.id);
  const Icon = status === 'copied' ? Check : kind === 'ai' ? Sparkles : Copy;

  return (
    <>
      <button
        aria-label={`Copy ${title} for ${form.name}`}
        className={clsx(
          'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 [&>svg]:size-4',
          appearance === 'cream'
            ? 'focus-visible:outline-fd-coral'
            : 'focus-visible:outline-brand',
          appearances[appearance]
        )}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setStatus('copied');
          } catch {
            setStatus('failed');
          }
        }}
        type="button"
      >
        <Icon
          aria-hidden="true"
          className={kind === 'ai' ? 'text-brand' : undefined}
        />
        <span aria-live="polite">
          {status === 'copied'
            ? kind === 'ai'
              ? 'Instructions copied'
              : 'Copied'
            : status === 'failed'
              ? 'Try copy again'
              : label}
        </span>
      </button>
      {kind === 'ai' && status === 'failed' && (
        <label className="block w-full text-sm">
          Select and copy these instructions manually.
          <textarea
            readOnly
            onFocus={(event) => event.target.select()}
            className="mt-2 block w-full rounded-lg border border-fd-sand bg-white p-3 text-base text-fd-navy"
            rows={6}
            value={text}
          />
        </label>
      )}
    </>
  );
}
