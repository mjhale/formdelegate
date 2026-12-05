'use client';

import clsx from 'clsx';
import {
  CircleHelp,
  ClipboardList,
  CreditCard,
  Inbox,
  LayoutDashboard,
  UserRound,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// A sidebar link. Text only in the full sidebar and the phone menu; an icon
// with a hidden label on the tablet icon rail.
export default function NavLink({
  exact = false,
  href,
  icon,
  label,
}: {
  exact?: boolean;
  href: string;
  icon: IconName;
  label: string;
}) {
  const pathname = usePathname();
  const Icon = icons[icon];
  const active = exact
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      aria-current={active ? 'page' : undefined}
      className={clsx(
        'flex min-h-11 items-center gap-3 rounded-[10px] px-3 no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-coral',
        'app-bar:min-h-12 app-bar:px-3.5 app-bar:text-[17px]',
        'app-rail:mx-auto app-rail:size-12 app-rail:justify-center app-rail:rounded-xl app-rail:px-0',
        active
          ? 'bg-fd-cream font-semibold text-fd-navy'
          : 'text-[#e6ecf5] hover:bg-white/[0.08] hover:text-white'
      )}
      href={href}
    >
      <Icon
        aria-hidden="true"
        className="hidden size-5 shrink-0 app-rail:block"
        strokeWidth={2}
      />
      <span className="app-rail:sr-only">{label}</span>
    </Link>
  );
}

type IconName =
  'billing' | 'dashboard' | 'forms' | 'inbox' | 'profile' | 'support' | 'team';

const icons = {
  billing: CreditCard,
  dashboard: LayoutDashboard,
  forms: ClipboardList,
  inbox: Inbox,
  profile: UserRound,
  support: CircleHelp,
  team: UsersRound,
} satisfies Record<IconName, typeof Inbox>;
