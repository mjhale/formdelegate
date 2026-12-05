import { LogOut } from 'lucide-react';
import Link from 'next/link';

import { LogoMark } from '../../(site)/_components/logo';
import { logoutUser } from '../actions';

import { initials } from './appStyles';
import { MenuCloseButton } from './mobileMenu';
import NavLink from './navLink';
import TeamSwitcher from './teamSwitcher';
import { RailTile, TileBand } from './tileBand';

interface TeamOption {
  id: string;
  name: string;
}

// The navy sidebar, pinned to the left edge. Below the desktop breakpoint it
// becomes an icon rail on a tall screen (a portrait tablet) or a menu that
// slides over the page from the top bar's menu button.
export const sidebarClass = [
  'fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden bg-fd-navy text-fd-cream',
  'lg:w-[240px]',
  'app-rail:w-[72px]',
  'app-bar:w-full app-bar:max-w-[420px] app-bar:-translate-x-full app-bar:invisible app-bar:transition-[transform,visibility] app-bar:duration-drawer app-bar:ease-drawer motion-reduce:transition-none',
  'app-bar:group-data-[menu-open=true]/app:visible app-bar:group-data-[menu-open=true]/app:translate-x-0',
].join(' ');

const sectionClass =
  'mx-3 mb-1.5 mt-[18px] font-geist-mono text-[11px] uppercase tracking-[0.08em] text-fd-mist app-rail:hidden';

// On the rail, a short rule stands in for each section name.
function RailDivider() {
  return (
    <span
      aria-hidden="true"
      className="mx-auto my-2 hidden h-px w-7 bg-[#2b3b5c] app-rail:block"
    />
  );
}

export default function Navbar({
  email,
  name,
  selectedTeamId,
  teams,
  workspaceSubtitle,
}: {
  email: string;
  name: string;
  selectedTeamId: string;
  teams: TeamOption[];
  workspaceSubtitle: string;
}) {
  return (
    <aside
      aria-label="Primary navigation"
      className={sidebarClass}
      id="primary-navigation"
    >
      <div className="flex items-center justify-between px-4 pt-[22px] app-bar:min-h-14 app-bar:pl-[18px] app-bar:pr-2 app-bar:pt-0 app-rail:justify-center app-rail:px-0 app-rail:pt-4">
        <Link
          aria-label="Form Delegate dashboard"
          className="flex min-h-11 items-center gap-2.5 px-2 text-lg font-semibold tracking-[-0.03em] text-fd-cream no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-coral app-bar:px-0 app-rail:size-12 app-rail:justify-center app-rail:px-0"
          href="/dashboard"
        >
          <LogoMark reversed size={26} />
          <span aria-hidden="true" className="app-rail:hidden">
            Form Delegate
          </span>
        </Link>
        <MenuCloseButton />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 [scrollbar-color:rgba(255,_255,_255,_0.2)_transparent] [scrollbar-width:thin] app-bar:px-3.5 app-rail:px-0 app-rail:pt-2">
        <div className="app-rail:hidden">
          <TeamSwitcher
            selectedTeamId={selectedTeamId}
            teams={teams}
            workspaceSubtitle={workspaceSubtitle}
          />
        </div>

        <nav
          aria-label="Sections"
          className="flex flex-col gap-0.5 app-rail:gap-1.5"
        >
          <p className={sectionClass}>Workspace</p>
          <NavLink exact href="/dashboard" icon="dashboard" label="Dashboard" />
          <NavLink exact href="/submissions" icon="inbox" label="Submissions" />
          <NavLink href="/forms" icon="forms" label="Forms" />

          <RailDivider />
          <p className={sectionClass}>Account</p>
          <NavLink exact href="/account" icon="profile" label="Profile" />
          <NavLink href="/account/billing" icon="billing" label="Billing" />
          <NavLink href="/account/team" icon="team" label="Team" />

          <p className={sectionClass}>Help</p>
          <NavLink href="/support" icon="support" label="Support" />
        </nav>
      </div>

      <div className="flex items-center gap-2.5 py-4 pl-6 pr-3 app-rail:flex-col app-rail:gap-1.5 app-rail:px-0 app-rail:pb-3.5 app-rail:pt-2">
        <span
          aria-hidden="true"
          className="grid size-[34px] shrink-0 place-items-center rounded-full bg-fd-peach text-xs font-semibold text-fd-navy"
          title={name || email}
        >
          {initials(name || email)}
        </span>
        <span className="min-w-0 flex-1 app-rail:sr-only">
          <span className="block truncate font-semibold">{name || email}</span>
          <span className="block truncate text-xs text-[#b9c5d8]">{email}</span>
        </span>
        <form action={logoutUser}>
          <button
            aria-label="Sign out"
            className="grid size-11 place-items-center rounded-[10px] text-[#b9c5d8] transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-coral"
            title="Sign out"
            type="submit"
          >
            <LogOut aria-hidden="true" className="size-[18px]" />
          </button>
        </form>
      </div>
      <TileBand className="app-rail:hidden" size={58} />
      <RailTile className="hidden app-rail:block" />
    </aside>
  );
}
