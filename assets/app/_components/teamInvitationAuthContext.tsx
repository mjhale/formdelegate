import Link from 'next/link';

export function TeamInvitationAuthContext({
  action,
  className = '',
}: {
  action: 'accept' | 'login' | 'signup';
  className?: string;
}) {
  const heading =
    action === 'accept'
      ? 'Join a Form Delegate team'
      : action === 'login'
        ? 'Sign in to accept this invitation'
        : 'Create an account to accept this invitation';

  const body =
    action === 'accept'
      ? 'You have been invited to join a team in Form Delegate.'
      : 'Finish this step with the invited email address, then we will take you back to the invitation.';
  const help =
    action === 'signup'
      ? 'Use the email address that received this invitation. After creating your account, you will return here to accept it.'
      : 'Use the email address that received this invitation. After signing in, you will return here to accept it.';

  return (
    <div className={`space-y-3 text-center ${className}`}>
      <p className="inline-flex items-center justify-center rounded-full bg-fd-blush px-3 py-1 font-medium text-xs uppercase tracking-[0.06em] text-brand-deep">
        Team invitation
      </p>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold leading-tight text-fd-navy">
          {heading}
        </h1>
        <p className="text-base leading-[1.5] text-fd-slate">{body}</p>
      </div>
      <p className="border-b border-t border-fd-line py-3 text-sm leading-6 text-fd-slate">
        {help}
      </p>
    </div>
  );
}

export function InvitationAuthActions({
  loginHref,
  signupHref,
}: {
  loginHref: string;
  signupHref: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Link
        href={loginHref}
        className="inline-flex min-h-12 items-center justify-center rounded-full bg-fd-navy px-5 text-base font-medium text-white transition-colors hover:bg-fd-night focus:outline-hidden focus-visible:ring-2 focus-visible:ring-fd-coral focus-visible:ring-offset-2"
      >
        Sign in to accept
      </Link>
      <Link
        href={signupHref}
        className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#d5dbe3] bg-white px-5 text-base font-medium text-fd-navy transition-colors hover:border-fd-navy focus:outline-hidden focus-visible:ring-2 focus-visible:ring-fd-coral focus-visible:ring-offset-2"
      >
        Create account
      </Link>
    </div>
  );
}

export function InvitationAccountSwitchLink({
  href,
  label,
  linkText,
}: {
  href: string;
  label: string;
  linkText: string;
}) {
  return (
    <div className="text-center text-base text-fd-slate">
      {label}{' '}
      <Link
        href={href}
        className="font-medium text-fd-navy underline decoration-fd-coral decoration-2 underline-offset-4 hover:text-brand"
      >
        {linkText}
      </Link>
    </div>
  );
}
