import type Submission from 'types/submission';
import LocalTime from './localTime';

const reasons: Record<string, string> = {
  manual_spam_match:
    'A reviewer marked a matching submission as spam on this form',
  similar_spam_campaign:
    'A reviewer marked a similarly worded message as spam on this form',
  unrealistic_earnings: 'Offers unusually high pay for a simple task',
  unsolicited_outreach:
    'Sales pitch with reply or trial instructions, or an offer to send bulk ads',
  suspicious_download:
    'Pairs a download link with password or login instructions',
  commercial_solicitation: 'Promotional or prize solicitation language',
  credential_request: 'Requests for sensitive credentials',
  many_links: 'Four or more links in the submitted text',
  repeated_content: 'Repeated content on this form within ten minutes',
  submission_burst:
    'Many submissions from this IP on this form within a minute',
  inspection_limit: 'Content exceeds the automatic inspection limit',
  empty_content: 'No readable text was provided',
  review_all: 'This form requires approval for every submission',
  filter_disabled: 'Spam filtering was disabled for this form',
};

export function isSpam(submission: Submission): boolean {
  return (
    Boolean(submission.flagged_at) || submission.moderation_status === 'spam'
  );
}

export function moderationLabel(submission: Submission): string {
  if (isSpam(submission)) return 'Spam';
  switch (submission.moderation_status) {
    case 'review':
      return 'Needs review';
    case 'pending':
      return 'Awaiting classification';
    case 'approved':
      return 'Approved';
    case 'accepted':
      return 'Accepted';
    default:
      return 'Not assessed';
  }
}

// One line on where a submission stands and who decided it.
export function statusLine(
  submission: Submission,
  currentUserId?: number
): string | null {
  const reviewer =
    submission.reviewed_by_id == null
      ? ''
      : submission.reviewed_by_id === currentUserId
        ? ' by you'
        : ' by a teammate';
  if (isSpam(submission)) {
    if (submission.reviewed_at) return `Marked as spam${reviewer}`;
    return submission.spam_assessment?.decision === 'spam'
      ? 'Caught by the spam filter'
      : 'Marked as spam';
  }
  switch (submission.moderation_status) {
    case 'approved':
      return `Approved${reviewer}`;
    case 'accepted':
      return submission.spam_assessment?.mode === 'off'
        ? 'Spam filtering was off'
        : 'Passed the spam filter';
    case 'review':
      return 'Held for review';
    case 'pending':
      return 'Waiting for the spam check';
    default:
      return null;
  }
}

export function isHeld(submission: Submission): boolean {
  return (
    Boolean(submission.flagged_at) ||
    ['pending', 'review', 'spam'].includes(submission.moderation_status ?? '')
  );
}

// The spam check for one submission. A held submission shows it as a
// highlighted box with its actions; otherwise it is a quiet note.
export default function ModerationDetails({
  submission,
  children,
}: {
  submission: Submission;
  children?: React.ReactNode;
}) {
  const assessment = submission.spam_assessment;
  const held = isHeld(submission);
  return (
    <section
      aria-label="Spam review"
      className={
        held
          ? 'rounded-xl border border-[#f6d6ca] bg-[#fff6f2] px-4 py-3.5'
          : 'text-meta text-[#3b4658]'
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_260px]">
          <h3
            className={
              held ? 'text-base font-semibold' : 'font-medium text-fd-navy'
            }
          >
            {moderationLabel(submission)}
          </h3>
          {held && (
            <p className="mt-1 text-[#3b4658]">
              {isSpam(submission)
                ? 'Further delivery is on hold. Choose Not spam to move this submission to your inbox.'
                : 'Delivery is on hold until you choose Approve. Its original content is preserved.'}
            </p>
          )}
          {submission.moderation_status === 'approved' && (
            <p className="mt-1">
              Approved for delivery. Approving again will not resend completed
              deliveries.
            </p>
          )}
          {assessment && (
            <>
              {submission.reviewed_at && (
                <h4 className="mt-2 font-medium">Original spam check</h4>
              )}
              {assessment.reasons.length > 0 ? (
                <ul className="mt-1.5 list-disc pl-[18px] text-[#3b4658]">
                  {assessment.reasons.map((reason) => (
                    <li key={reason}>
                      {Object.hasOwn(reasons, reason)
                        ? reasons[reason]
                        : 'Unrecognized spam signal'}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1">No configured spam signals were found.</p>
              )}
              <details className="mt-1.5 tabular-nums text-xs text-fd-slate">
                <summary className="cursor-pointer py-1">
                  Assessment details
                </summary>
                Original assessment: {assessment.decision}. Rule score:{' '}
                {assessment.score} (not a probability).
              </details>
            </>
          )}
          {!assessment && (
            <p className="mt-1 text-fd-slate">
              No automatic assessment is available. For submissions created
              before built-in filtering, approval does not replay historical
              notifications.
            </p>
          )}
          {submission.reviewed_at && (
            <p className="mt-1 tabular-nums text-xs text-fd-slate">
              Last reviewed: <LocalTime dateTime={submission.reviewed_at} />
            </p>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
