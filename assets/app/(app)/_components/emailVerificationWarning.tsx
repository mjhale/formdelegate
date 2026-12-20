'use client';

import useRefreshOnReturn from './useRefreshOnReturn';
import { MailWarning } from 'lucide-react';
import Link from 'next/link';

import { appTextLinkClass } from './appStyles';

// Shown until the signed-in person confirms their email address, because
// their forms reject submissions until then.
export default function EmailVerificationWarning({
  className = '',
}: {
  className?: string;
}) {
  useRefreshOnReturn();

  return (
    <section
      className={`flex items-start gap-3 rounded-[14px] border border-[#f3c9b4] bg-[#fff6f2] px-4 py-3 text-fd-navy ${className}`}
      role="status"
    >
      <MailWarning
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-brand"
      />
      <div className="min-w-0">
        <p className="font-semibold">Please verify your email address</p>
        <p>Your forms cannot accept submissions until you verify your email.</p>
        <Link
          href="/user-confirmation/request"
          className={`${appTextLinkClass} text-sm`}
        >
          Request a new verification email
        </Link>
      </div>
    </section>
  );
}
