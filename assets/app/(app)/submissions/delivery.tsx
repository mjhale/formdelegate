import type { Delivery, DeliveryError, DeliveryState } from 'types/submission';
import type Submission from 'types/submission';
import { useState, useTransition } from 'react';
import type { TagTone } from '../_components/appStyles';
import { Button } from '../_components/button';
import { Tag } from '../_components/pageHeader';
import LocalTime from './localTime';
import { isHeld } from './moderationDetails';

const states: Record<DeliveryState, [string, TagTone]> = {
  pending: ['Pending', 'neutral'],
  retrying: ['Retrying', 'warning'],
  delivered: ['Delivered', 'success'],
  failed: ['Failed', 'danger'],
  held: ['Held', 'neutral'],
};

const errors: Record<DeliveryError, string> = {
  timeout: 'Request timed out',
  dns: 'DNS lookup failed',
  connection: 'Connection failed',
  http_4xx: 'Client error (4xx)',
  http_5xx: 'Server error (5xx)',
  auth: 'Authentication failed',
  rejected: 'Delivery rejected',
  unsafe_destination: 'Unsafe destination',
  retries_exhausted: 'Retries exhausted',
};

type RetryAction = (
  submissionId: string,
  deliveryId: number
) => Promise<string | null>;

export interface DeliveryRetry {
  run?: (submissionId: string, delivery: Delivery) => void;
  pending?: number;
  submissionId?: string;
  feedback?: React.ReactNode;
}

interface RetryNotice {
  submissionId: string;
  message: string;
  error: boolean;
}

interface RetryScope {
  teamId: string;
  currentUserId: number;
}

// Retrying the last result in the failed inbox can redirect to an earlier
// page. Only that member's failed inbox may restore the notice on remount.
const CARRY_MS = 5000;
type CarriedNotice = { scope: RetryScope; notice: RetryNotice; at: number };
let carried: CarriedNotice | undefined;

export function restoredRetryNotice(
  candidate: CarriedNotice | undefined,
  scope: RetryScope | undefined,
  now = Date.now()
) {
  if (
    candidate &&
    scope &&
    candidate.scope.teamId === scope.teamId &&
    candidate.scope.currentUserId === scope.currentUserId &&
    now - candidate.at < CARRY_MS
  ) {
    return candidate.notice;
  }
}

// The inbox owns this above the paged reader.
export function useDeliveryRetry(
  action?: RetryAction,
  carryFor?: RetryScope
): DeliveryRetry {
  const [pending, startRetry] = useTransition();
  const [target, setTarget] = useState<number>();
  const [notice, setNotice] = useState(() =>
    restoredRetryNotice(carried, carryFor)
  );
  function run(submissionId: string, delivery: Delivery) {
    if (!action || pending || delivery.id === null) return;
    carried = undefined;
    setNotice(undefined);
    setTarget(delivery.id);
    startRetry(async () => {
      const error = await action(submissionId, delivery.id).catch(
        () =>
          'We couldn’t confirm the retry. Refresh to check the delivery status.'
      );
      const next = {
        submissionId,
        message: error ?? 'Retry queued using current integration settings.',
        error: !!error,
      };
      if (carryFor) carried = { scope: carryFor, notice: next, at: Date.now() };
      setNotice(next);
    });
  }
  return {
    run: action && run,
    pending: pending ? target : undefined,
    submissionId: notice?.submissionId,
    feedback: notice && (
      <p
        role={notice.error ? 'alert' : 'status'}
        className="my-2 rounded-lg bg-fd-cream px-3 py-2 text-sm [overflow-wrap:anywhere]"
      >
        {notice.message}
      </p>
    ),
  };
}

export default function DeliveryLog({
  submission,
  retry,
  moderating,
}: {
  submission: Submission;
  retry: DeliveryRetry;
  moderating: boolean;
}) {
  const deliveries = submission.deliveries;
  const held = isHeld(submission);
  return (
    <section
      aria-label="Delivery"
      className="mt-6 border-t border-fd-line pt-4 text-[13px]"
    >
      <h3 className="text-sm font-semibold">Delivery</h3>
      {retry.submissionId === submission.id && retry.feedback}
      {!deliveries.length && (
        <p className="mt-1 text-fd-slate">No deliveries recorded.</p>
      )}
      <ul className="divide-y divide-fd-line">
        {deliveries.map((delivery, index) => {
          const [label, tone] = states[delivery.state];
          const webhook = delivery.integration_type === 'webhook';
          const canRetry =
            delivery.state === 'failed' &&
            delivery.can_retry &&
            delivery.id !== null &&
            !held &&
            !!retry.run;
          const target =
            delivery.retry_destination_label ?? delivery.destination_label;
          return (
            <li
              key={delivery.id ?? `held-${index}`}
              className="flex flex-wrap items-center gap-3 py-3"
            >
              <div className="min-w-0 flex-[1_1_12rem]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">
                    {webhook ? 'Webhook' : 'Email'} ·{' '}
                    {delivery.retry_destination_label && 'Last attempt to '}
                    {delivery.destination_label}
                  </span>
                  <Tag tone={tone}>{label}</Tag>
                </div>
                <p className="mt-1 text-xs tabular-nums text-fd-slate">
                  {delivery.attempts} lifetime{' '}
                  {delivery.attempts === 1 ? 'attempt' : 'attempts'} · Up to{' '}
                  {delivery.max_attempts} per run
                </p>
                <p className="mt-1 text-xs text-fd-slate">
                  Last attempt{' '}
                  {delivery.last_attempt_at ? (
                    <LocalTime dateTime={delivery.last_attempt_at} />
                  ) : (
                    'not recorded'
                  )}
                  {webhook && delivery.response_status !== null && (
                    <> · HTTP {delivery.response_status}</>
                  )}
                  {delivery.error_code && <> · {errors[delivery.error_code]}</>}
                </p>
                {canRetry && (
                  <p className="mt-1 text-xs text-fd-slate">
                    Retry uses the current settings
                    {delivery.retry_destination_label && (
                      <>
                        {' '}
                        for <strong>{target}</strong>
                      </>
                    )}
                    .
                  </p>
                )}
              </div>
              {canRetry && (
                <Button
                  type="button"
                  size="small"
                  className="max-md:min-h-11"
                  aria-label={`Retry delivery using current settings for ${target}`}
                  disabled={moderating || retry.pending !== undefined}
                  onClick={() => retry.run?.(submission.id, delivery)}
                >
                  {retry.pending === delivery.id ? 'Queueing…' : 'Retry'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {deliveries.some(({ state }) => state === 'delivered') && (
        <p className="text-xs text-fd-slate">
          Delivered means the webhook or email provider accepted the submission.
        </p>
      )}
    </section>
  );
}
