import { ChevronsUpDown, LogOut } from 'lucide-react';
import Link from 'next/link';

import { LogoMark } from '../../(site)/_components/logo';
import { logoutUser } from '../actions';
import type { FormFilterMetadata } from '../submissions/formFilterSummary';
import { initials } from './appStyles';
import { MenuCloseButton } from './mobileMenu';
import WorkspaceLinks from './navLink';
import TeamSwitcher from './teamSwitcher';
import { PostboxTiles } from './tileBand';

export const sidebarClass = [
  'fixed inset-y-0 left-0 z-40 flex w-[clamp(196px,18vw,232px)] flex-col overflow-y-auto bg-fd-navy text-fd-cream',
  'app-bar:w-full app-bar:max-w-[390px] app-bar:-translate-x-full app-bar:invisible app-bar:transition-[transform,visibility] app-bar:duration-drawer app-bar:ease-drawer motion-reduce:transition-none',
  'app-bar:group-data-[menu-open=true]/app:visible app-bar:group-data-[menu-open=true]/app:translate-x-0',
].join(' ');

export default function Navbar({
  email,
  name,
  selectedTeamId,
  teams,
  workspaceSubtitle,
  forms,
  reviewCount,
}: {
  email: string;
  name: string;
  selectedTeamId: string;
  teams: { id: string; name: string }[];
  workspaceSubtitle: string;
  forms: FormFilterMetadata[];
  reviewCount?: number;
}) {
  return (
    <aside
      aria-label="Primary navigation"
      className={sidebarClass}
      id="primary-navigation"
    >
      <div className="flex min-h-16 items-center justify-between px-5 app-bar:pr-2">
        <Link
          aria-label="Form Delegate inbox"
          className="flex min-h-11 items-center gap-2 text-base font-semibold tracking-tight"
          href="/submissions"
        >
          <LogoMark reversed size={22} /> Form Delegate
        </Link>
        <MenuCloseButton />
      </div>
      <WorkspaceLinks forms={forms} reviewCount={reviewCount} />
      <div className="mt-auto px-3 py-4">
        <details className="group/account flex flex-col-reverse">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-lg px-1.5 text-[13px] hover:bg-white/10 [&::-webkit-details-marker]:hidden">
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-full bg-fd-peach text-xs font-semibold text-fd-navy"
            >
              {initials(name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium" title={email}>
                {name}
              </span>
              <span className="block truncate text-xs text-[#b9c5d8]">
                {teams.find((team) => team.id === selectedTeamId)?.name}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0" aria-hidden="true" />
          </summary>
          <TeamSwitcher
            selectedTeamId={selectedTeamId}
            teams={teams}
            workspaceSubtitle={workspaceSubtitle}
          />
          <nav
            aria-label="Account and workspace"
            className="mt-2 grid text-sm [&>a]:flex [&>a]:min-h-11 [&>a]:items-center [&>a]:rounded-lg [&>a]:px-3 [&>a:hover]:bg-white/10"
          >
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/account">Profile</Link>
            <Link href="/account/billing">Billing</Link>
            <Link href="/account/team">Team</Link>
            <Link href="/support">Support</Link>
          </nav>
          <form action={logoutUser}>
            <button
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-fd-mist hover:bg-white/10 hover:text-white"
              type="submit"
            >
              <LogOut aria-hidden="true" className="size-4" /> Sign out
            </button>
          </form>
        </details>
      </div>
      <PostboxTiles />
    </aside>
  );
}
