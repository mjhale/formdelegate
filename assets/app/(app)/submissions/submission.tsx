import type SubmissionType from 'types/submission';
import type { FileUploadField } from 'types/submission';

import { Paperclip } from 'lucide-react';

import { monoLabelClass } from '../_components/appStyles';
import { Card, CardHeader, CardTitle } from '../_components/card';
import LocalTime from './localTime';
import ModerationDetails, { isHeld } from './moderationDetails';

// One submission on its own page: the message, its files and fields, then
// the spam check and what was recorded about the sender.
export function SubmissionDetailsView({
  id,
  submission,
}: {
  id: string;
  submission: SubmissionType;
}) {
  const entries = Object.entries(submission.data || {});
  const stringFields = entries.filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string'
  );
  const fileFields = entries.filter(([, value]) => typeof value !== 'string');
  const files = fileFields.flatMap(([, value]) =>
    value && typeof value === 'object'
      ? Array.isArray(value)
        ? value
        : [value]
      : []
  );
  const unreadable = fileFields.filter(
    ([, value]) => !value || typeof value !== 'object'
  );
  const held = isHeld(submission);

  return (
    <div className="mt-8 flex flex-col gap-6" id={id}>
      {held && <ModerationDetails submission={submission} />}

      <Card>
        <CardHeader>
          <CardTitle>Message</CardTitle>
          <span className="font-geist-mono text-xs text-fd-slate">
            <LocalTime
              dateTime={submission.inserted_at}
              options={{ dateStyle: 'medium', timeStyle: 'short' }}
            />
          </span>
        </CardHeader>
        <div className="px-5 py-5">
          <p className="max-w-[680px] whitespace-pre-wrap text-[17px] leading-[1.6] [overflow-wrap:anywhere]">
            {messageBody(submission)}
          </p>

          {files.length > 0 && (
            <div className="mt-[22px] flex flex-wrap gap-2.5">
              {files.map((file, index) => (
                <Attachment file={file} key={`${file.url}-${index}`} />
              ))}
            </div>
          )}

          {(stringFields.length > 0 || unreadable.length > 0) && (
            <>
              <h2 className={`${monoLabelClass} mt-[30px]`}>Fields</h2>
              <dl className="mt-2.5 flex flex-col gap-2.5">
                {stringFields.map(([key, value]) => (
                  <Field key={key} label={key} value={value} />
                ))}
                {unreadable.map(([key]) => (
                  <Field
                    key={key}
                    label={key}
                    value="Unable to load this field."
                  />
                ))}
              </dl>
            </>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sender details and spam check</CardTitle>
        </CardHeader>
        <div className="flex flex-col gap-5 px-5 py-5">
          <dl className="flex flex-col gap-2 font-geist-mono text-xs text-[#3b4658]">
            <Field label="Form" value={submission.form.name} />
            <Field
              label="IP address"
              value={submission.sender_ip || 'Not recorded'}
            />
            <Field
              label="Referrer"
              value={submission.sender_referrer || 'Not recorded'}
            />
            <Field
              label="User agent"
              value={submission.sender_user_agent || 'Not recorded'}
            />
          </dl>
          {!held && (
            <div className="border-t border-fd-line pt-4">
              <ModerationDetails submission={submission} />
            </div>
          )}
        </div>
      </Card>
    </div>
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
        <span className="block font-geist-mono text-[11px] text-fd-slate">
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
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      <dt className="flex-[0_0_120px] pt-0.5 font-geist-mono text-xs text-fd-slate [overflow-wrap:anywhere]">
        {label}
      </dt>
      <dd className="min-w-0 flex-[1_1_220px] [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
  );
}

function messageBody(submission: SubmissionType) {
  if (submission.body?.trim()) return submission.body;

  const text = Object.values(submission.data || {})
    .filter((value) => typeof value === 'string' && value.trim().length > 0)
    .join('\n');

  return text || 'No message text was provided.';
}

function formatBytes(size?: number) {
  if (typeof size !== 'number' || !Number.isFinite(size)) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
