import { MailWarning } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';

import { fetchSignedInProfile } from 'utils/profile';

import { appTextLinkClass } from './appStyles';

// Shown until the signed-in person confirms their email address, because
// their forms reject submissions until then.
export default async function EmailVerificationWarning({
  className = '',
}: {
  className?: string;
}) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  const userId = cookieStore.get('user_id')?.value;

  // Bypass the private profile cache so confirmation is reflected on reload.
  const { user } = await fetchSignedInProfile(accessToken, userId);

  if (user.confirmed_at) return null;

  return (
    <section
      aria-labelledby="email-verification-heading"
      className={`flex items-start gap-3 rounded-[14px] border border-[#f3c9b4] bg-[#fff6f2] p-4 text-fd-navy ${className}`}
      role="status"
    >
      <MailWarning
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-brand"
      />
      <div className="min-w-0">
        <h2 id="email-verification-heading" className="text-base font-semibold">
          Please verify your email address
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-[#3b4658]">
          You can create and configure forms, but form submissions will not be
          accepted until you verify your email address. Check your inbox for the
          confirmation link.
        </p>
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
