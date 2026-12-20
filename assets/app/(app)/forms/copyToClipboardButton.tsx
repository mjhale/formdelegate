'use client';

import clsx from 'clsx';
import { Copy } from 'lucide-react';
import { useState } from 'react';

import { publicFormEndpoint } from 'utils/publicFormEndpoint';

const appearances = {
  // A borderless text button, for inside an endpoint field.
  plain:
    'min-h-11 gap-1.5 rounded-full px-2 font-medium text-fd-navy hover:text-brand',
  // A cream pill, for the navy endpoint panel.
  cream:
    'min-h-11 gap-2 rounded-full bg-fd-cream px-[18px] font-medium text-fd-navy hover:bg-white',
};

export default function CopyToClipboardButton({
  appearance = 'plain',
  form,
  html,
}: {
  html?: string;
  appearance?: keyof typeof appearances;
  form: { id: string; name: string };
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const label = html
    ? 'Copy HTML'
    : appearance === 'cream'
      ? 'Copy URL'
      : 'Copy';
  return (
    <button
      aria-label={`Copy ${html ? 'HTML' : 'endpoint'} for ${form.name}`}
      className={clsx(
        'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 [&>svg]:size-4',
        appearance === 'cream'
          ? 'focus-visible:outline-fd-coral'
          : 'focus-visible:outline-brand',
        appearances[appearance]
      )}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(
            html ?? publicFormEndpoint(form.id)
          );
          setStatus('copied');
        } catch {
          setStatus('failed');
        }
      }}
      type="button"
    >
      <Copy aria-hidden="true" />
      <span aria-live="polite">
        {status === 'copied'
          ? 'Copied'
          : status === 'failed'
            ? 'Try copy again'
            : label}
      </span>
    </button>
  );
}
