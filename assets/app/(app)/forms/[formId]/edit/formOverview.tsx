import type Form from 'types/form';
import type Submission from 'types/submission';

import Link from 'next/link';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import LocalTime from '../../../submissions/localTime';
import { messageParts } from '../../../submissions/messageParts';
import { protectionNotes } from '../../protection';

const dateOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
} as const;

// What the form has received, above its settings: a line of numbers and the
// newest submissions in its inbox.
export default function FormOverview({
  form,
  deliveries,
}: {
  form: Form;
  deliveries: Form['delivery_summary'];
}) {
  const warnings = protectionNotes(form).filter((note) => note.warning);
  return (
    <section aria-label="Form activity" className="mb-8">
      <p className="flex flex-wrap gap-x-2 gap-y-1 text-[13px] text-fd-slate">
        <span>
          <strong className="font-semibold tabular-nums text-fd-navy">
            {form.submission_count.toLocaleString()}
          </strong>{' '}
          total {form.submission_count === 1 ? 'submission' : 'submissions'}
        </span>
        <span>
          · Created{' '}
          <LocalTime dateTime={form.inserted_at} options={dateOptions} />
        </span>
        <span>
          · Updated{' '}
          <LocalTime dateTime={form.updated_at} options={dateOptions} />
        </span>
      </p>
      {warnings.length > 0 && (
        <p className="mt-3 rounded-lg border border-[#f3c9b4] bg-[#fff6f2] px-3.5 py-2.5 text-[13px]">
          {warnings.map((note) => note.label).join('. ')}. You can change this
          in the settings below.
        </p>
      )}
      <LatestSubmissions formId={form.id} />
      {!!deliveries?.length && (
        <section aria-label="Delivery history" className="mt-5 text-[13px]">
          <h2 className="font-medium text-fd-slate">Delivery history</h2>
          <ul className="mt-1 divide-y divide-fd-line border-y border-fd-line">
            {deliveries.map((destination) => (
              <li
                key={destination.form_integration_id}
                className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-3"
              >
                <span className="font-medium [overflow-wrap:anywhere]">
                  {destination.integration_type === 'email'
                    ? 'Email'
                    : 'Webhook'}{' '}
                  · {destination.destination_label}
                </span>
                <DeliveryTime
                  label="Last success"
                  value={destination.last_success_at}
                />
                <DeliveryTime
                  label="Last failure"
                  value={destination.last_failure_at}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function DeliveryTime({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <span className="flex flex-wrap gap-x-2 sm:flex-col">
      <span className="text-fd-slate">{label}</span>
      {value ? (
        <LocalTime
          dateTime={value}
          options={{ ...dateOptions, hour: 'numeric', minute: '2-digit' }}
        />
      ) : (
        'None recorded'
      )}
    </span>
  );
}

async function LatestSubmissions({ formId }: { formId: string }) {
  const { accessToken, selectedTeam } = await getProfileContext();
  const params = new URLSearchParams({ view: 'inbox', page_size: '3' });
  params.append('form[]', formId);
  let latest: Submission[] = [];
  try {
    const response = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/submissions?${params}`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (response.ok) latest = (await response.json()).data ?? [];
  } catch {
    // The settings below still work without the latest submissions.
  }
  if (latest.length === 0) return null;
  return (
    <>
      <h2 className="mt-5 text-[13px] font-medium text-fd-slate">
        Latest inbox submissions
      </h2>
      <ul className="mt-1 divide-y divide-fd-line border-y border-fd-line">
        {latest.slice(0, 3).map((submission) => {
          const { sender, body, extra } = messageParts(submission);
          const preview =
            body || extra.map(([key, value]) => `${key}: ${value}`).join(' · ');
          return (
            <li key={submission.id}>
              <Link
                href={`/submissions/${selectedTeam.id}/${submission.id}`}
                className="flex min-h-11 items-baseline gap-3 py-2.5 hover:bg-[#fafaf9]"
              >
                <span
                  className={`w-[30%] max-w-48 shrink-0 truncate ${submission.read === false ? 'font-semibold' : ''}`}
                >
                  {sender}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-fd-slate">
                  {preview}
                </span>
                <LocalTime
                  dateTime={submission.inserted_at}
                  options={{ month: 'short', day: 'numeric' }}
                  className="shrink-0 text-xs tabular-nums text-fd-slate"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
