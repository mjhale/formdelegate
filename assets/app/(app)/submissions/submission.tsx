'use client';

import type Submission from 'types/submission';
import type { FileUploadField } from 'types/submission';
import {
  Check,
  ChevronDown,
  Copy,
  Paperclip,
  Reply,
  Trash2,
} from 'lucide-react';
import { useOptimistic, useState } from 'react';
import Link from 'next/link';
import FormMark from '../_components/formMark';
import { Button, ButtonAnchor } from '../_components/button';
import DeliveryLog, { type DeliveryRetry } from './delivery';
import LocalTime from './localTime';
import { messageParts } from './messageParts';
import ModerationDetails, {
  isHeld,
  isSpam,
  statusLine,
} from './moderationDetails';

export { messageParts };
export type ReviewAction = (data: FormData) => Promise<void>;

export function confirmDelete(selectedCount?: number) {
  // The checked row and the open submission can be different.
  const target =
    selectedCount === undefined
      ? 'this submission and its files'
      : selectedCount === 1
        ? '1 selected submission and its files'
        : `${selectedCount} submissions and their files`;
  return window.confirm(`Permanently delete ${target}? This cannot be undone.`);
}

export function DeleteForm({
  id,
  action,
  disabled,
  className = '',
}: {
  id: string;
  action: ReviewAction;
  disabled: boolean;
  className?: string;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(event) => {
        if (!confirmDelete()) event.preventDefault();
      }}
    >
      <input type="hidden" name="submissionSelect" value={id} />
      <button
        type="submit"
        disabled={disabled}
        aria-label="Delete submission"
        title="Delete"
        className="grid size-11 place-items-center rounded-full text-fd-slate hover:bg-fd-cream hover:text-brand disabled:opacity-45"
      >
        <Trash2 size={16} />
      </button>
    </form>
  );
}

export function useModeration() {
  // Form actions run in a transition. Disable all verdicts immediately,
  // including buttons in the other form, until revalidation completes.
  const [moderating, setModerating] = useOptimistic(false);
  function moderate(action: ReviewAction, data: FormData) {
    setModerating(true);
    return action(data);
  }
  return { moderating, moderate };
}

export function SubmissionDetailsView({
  submission: s,
  retry,
  formIndex,
  onApprove,
  onSpam,
  onDelete,
  onMarkUnread,
  moderating = false,
  currentUserId,
  children,
}: {
  submission: Submission;
  retry: DeliveryRetry;
  formIndex?: number;
  onApprove?: ReviewAction;
  onSpam?: ReviewAction;
  onDelete?: ReviewAction;
  moderating?: boolean;
  onMarkUnread?: () => void;
  currentUserId?: number;
  children?: React.ReactNode;
}) {
  const { sender, email, body, extra, fields, files } = messageParts(s);
  const held = isHeld(s);
  const status = statusLine(s, currentUserId);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <article className="max-w-[740px] pb-10 pt-7 [overflow-wrap:anywhere] max-md:pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fd-slate">
        <p>
          <LocalTime
            dateTime={s.inserted_at}
            options={{
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            }}
          />
          {status && <> · {status}</>}
        </p>
        {formIndex != null && (
          <Link
            className="inline-flex min-h-11 max-w-full items-center gap-1.5 font-medium text-fd-navy md:hidden"
            href={`/forms/${s.form.id}/edit`}
          >
            <FormMark small index={formIndex} />
            <span className="truncate">{s.form.name}</span>
          </Link>
        )}
      </div>
      <h2 className="mt-3 text-2xl font-semibold">{sender}</h2>
      {email && email !== sender && (
        <p className="mt-1 text-fd-slate">{email}</p>
      )}
      {body && (
        <p className="mt-7 max-w-[62ch] whitespace-pre-wrap text-lg">{body}</p>
      )}
      {files.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2.5">
          {files.map((file, i) => (
            <Attachment key={i} file={file} />
          ))}
        </div>
      )}
      {extra.length > 0 && (
        <dl className="mt-5 grid gap-3">
          {extra.map(([key, value]) => (
            <Field key={key} label={key} value={value} />
          ))}
        </dl>
      )}
      <details className="group mt-6 border-t border-fd-line">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-medium text-fd-slate hover:text-fd-navy [&::-webkit-details-marker]:hidden">
          All submitted fields
          <ChevronDown size={16} className="group-open:rotate-180" />
        </summary>
        <dl className="mb-4 grid gap-3">
          {fields.map(([key, value]) => (
            <Field key={key} label={key} value={value} />
          ))}
          {files.map((file, i) => (
            <Field key={i} label={file.field_name} value={file.file_name} />
          ))}
        </dl>
        <details className="mb-5">
          <summary className="min-h-11 cursor-pointer text-sm text-fd-slate">
            Sender details and spam check
          </summary>
          <dl className="mb-3 grid gap-2 font-mono text-xs">
            <Field label="IP address" value={s.sender_ip || 'Not recorded'} />
            <Field
              label="Referrer"
              value={s.sender_referrer || 'Not recorded'}
            />
            <Field
              label="User agent"
              value={s.sender_user_agent || 'Not recorded'}
            />
          </dl>
          {!held && <ModerationDetails submission={s} />}
        </details>
      </details>
      <div className="mt-3">
        {held ? (
          <ModerationDetails submission={s}>
            <div className="flex flex-wrap gap-2">
              {onApprove && (
                <form action={onApprove}>
                  <input type="hidden" name="submissionSelect" value={s.id} />
                  <Button variant="primary" type="submit" disabled={moderating}>
                    {isSpam(s) ? 'Not spam' : 'Approve'}
                  </Button>
                </form>
              )}
              {onSpam && !isSpam(s) && (
                <form action={onSpam}>
                  <input type="hidden" name="submissionSelect" value={s.id} />
                  <Button type="submit" disabled={moderating}>
                    Mark as spam
                  </Button>
                </form>
              )}
              {onDelete && (
                <DeleteForm
                  id={s.id}
                  action={onDelete}
                  disabled={moderating}
                  className="ml-auto"
                />
              )}
            </div>
          </ModerationDetails>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {email && (
                <>
                  <ButtonAnchor
                    variant="primary"
                    href={`mailto:${encodeURIComponent(email).replace(/%40/g, '@')}`}
                    aria-label="Reply in your mail app"
                  >
                    <Reply aria-hidden="true" />
                    Reply
                  </ButtonAnchor>
                  <button
                    type="button"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-xs font-medium hover:bg-fd-cream"
                    aria-label="Copy sender email"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(email);
                        setCopy('copied');
                      } catch {
                        setCopy('failed');
                      }
                    }}
                  >
                    {copy === 'copied' ? (
                      <Check size={16} />
                    ) : (
                      <Copy size={16} />
                    )}
                    <span role="status">
                      {copy === 'copied'
                        ? 'Copied'
                        : copy === 'failed'
                          ? 'Copy failed'
                          : 'Copy email'}
                    </span>
                  </button>
                </>
              )}
              {onMarkUnread && (
                <button
                  type="button"
                  className="ml-auto min-h-11 px-2 text-xs text-fd-slate hover:text-fd-navy"
                  onClick={onMarkUnread}
                >
                  Mark unread
                </button>
              )}
              {onSpam && (
                <form action={onSpam} className={onMarkUnread ? '' : 'ml-auto'}>
                  <input type="hidden" name="submissionSelect" value={s.id} />
                  <button
                    type="submit"
                    disabled={moderating}
                    className="min-h-11 text-xs text-fd-slate hover:text-brand disabled:opacity-45"
                  >
                    Mark as spam
                  </button>
                </form>
              )}
              {onDelete && (
                <DeleteForm
                  id={s.id}
                  action={onDelete}
                  disabled={moderating}
                  className={onMarkUnread || onSpam ? '' : 'ml-auto'}
                />
              )}
            </div>
            {children}
          </>
        )}
      </div>
      <DeliveryLog submission={s} retry={retry} moderating={moderating} />
    </article>
  );
}

function Attachment({ file }: { file: FileUploadField }) {
  return (
    <a
      className="flex min-h-[52px] max-w-full items-center gap-2.5 rounded-[10px] border border-fd-line px-3.5 py-2 text-fd-navy no-underline hover:border-fd-slate"
      href={file.url}
      rel="noreferrer"
      target="_blank"
    >
      <Paperclip aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="min-w-0">
        <span className="block font-medium [overflow-wrap:anywhere]">
          {file.file_name}
        </span>
        <span className="block tabular-nums text-xs text-fd-slate">
          {[file.field_name, formatBytes(file.file_size)]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
    </a>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(70px,24%)_1fr] gap-x-4 [overflow-wrap:anywhere]">
      <dt className="text-fd-slate first-letter:uppercase">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap">{value}</dd>
    </div>
  );
}

function formatBytes(size?: number) {
  if (typeof size !== 'number' || !Number.isFinite(size)) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
