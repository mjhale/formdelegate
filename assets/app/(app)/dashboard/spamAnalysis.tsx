import Link from 'next/link';

import { appTextLinkClass } from '../_components/appStyles';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../_components/card';

export interface SpamActivityDay {
  day: string;
  submission_count: number;
  spam_count?: number;
}

export function summarizeSpam(activity: SpamActivityDay[]) {
  const days = activity.slice(-30);
  if (
    !days.length ||
    days.some(
      (day) =>
        !Number.isInteger(day.spam_count) ||
        day.spam_count! < 0 ||
        !Number.isInteger(day.submission_count) ||
        day.submission_count < day.spam_count!
    )
  ) {
    return null;
  }

  const spam = days.reduce((total, day) => total + day.spam_count!, 0);
  const submissions = days.reduce(
    (total, day) => total + day.submission_count,
    0
  );
  return {
    days,
    spam,
    submissions,
    rate: submissions ? (spam / submissions) * 100 : 0,
  };
}

export default function SpamAnalysis({
  activity,
  className,
}: {
  activity: SpamActivityDay[];
  className?: string;
}) {
  const summary = summarizeSpam(activity);
  const daily = summary?.days.slice(-14) ?? [];
  const maxCount = Math.max(1, ...daily.map((day) => day.spam_count!));

  return (
    <Card className={className}>
      <CardHeader>
        <div>
          <CardTitle>Spam analysis</CardTitle>
          <CardDescription>Last 30 days</CardDescription>
        </div>
      </CardHeader>
      {summary ? (
        <div className="px-5 py-4">
          <p className="flex items-baseline gap-2.5">
            <strong className="text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
              {summary.spam.toLocaleString()}
            </strong>
            <span className="text-fd-slate">flagged as spam</span>
          </p>
          <p className="mb-3 mt-1.5 font-geist-mono text-xs text-fd-slate">
            {summary.submissions
              ? `${summary.rate.toFixed(1)}% of ${summary.submissions.toLocaleString()} submissions`
              : 'No submissions in this period'}
          </p>
          <ol
            aria-label="Daily spam counts for the last 14 days"
            className="flex h-11 items-end gap-1.5"
          >
            {daily.map((day) => {
              const label = `${day.day}: ${day.spam_count} flagged as spam`;
              return (
                <li
                  key={day.day}
                  aria-label={label}
                  title={label}
                  className="flex h-full min-w-0 flex-1 items-end"
                >
                  <span
                    aria-hidden="true"
                    className={
                      day.spam_count
                        ? 'w-full bg-fd-navy'
                        : 'h-0.5 w-full bg-fd-line'
                    }
                    style={
                      day.spam_count
                        ? { height: `${(day.spam_count / maxCount) * 100}%` }
                        : undefined
                    }
                  />
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[13px] leading-5 text-fd-slate">
            {summary.spam === 0 && summary.submissions > 0
              ? 'No spam flagged in this period. '
              : ''}
            Counts automatic and manual flags by arrival date.
          </p>
          <Link href="/submissions" className={appTextLinkClass}>
            Review submissions
          </Link>
        </div>
      ) : (
        <p className="p-5 text-sm leading-6 text-fd-slate">
          Spam statistics are unavailable. The API must provide daily spam
          counts before this summary can be shown.
        </p>
      )}
    </Card>
  );
}
