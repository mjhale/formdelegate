'use client';

import { ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { selectTeam } from '../actions';

interface TeamOption {
  id: string;
  name: string;
}

// The workspace card at the top of the sidebar. With more than one team it
// is a select that switches the current team.
export default function TeamSwitcher({
  selectedTeamId,
  teams,
  workspaceSubtitle,
}: {
  selectedTeamId: string;
  teams: TeamOption[];
  workspaceSubtitle: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const selectedTeam =
    teams.find((team) => team.id === selectedTeamId) || teams[0];
  const teamName = selectedTeam?.name || 'Workspace';
  const canSwitch = teams.length > 1;

  return (
    <form className="relative mt-3.5 flex items-center justify-between gap-2 rounded-[10px] bg-[#1e2d4d] px-3 py-2.5 text-fd-cream transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-fd-coral has-[select:hover]:bg-[#26365a] app-bar:px-3.5 app-bar:py-3">
      <span className="min-w-0">
        <span className="block truncate font-semibold">{teamName}</span>
        <span className="block font-geist-mono text-[11px] text-[#b9c5d8]">
          {workspaceSubtitle}
        </span>
      </span>
      {canSwitch ? (
        <>
          <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" />
          <select
            aria-label="Workspace"
            className="absolute inset-0 w-full cursor-pointer opacity-0 focus:outline-none"
            defaultValue={selectedTeamId}
            disabled={isPending}
            id="team_id"
            key={selectedTeamId}
            name="team_id"
            onChange={(event) => {
              const nextTeamId = event.currentTarget.value;
              const formData = new FormData();
              formData.set('team_id', nextTeamId);
              startTransition(async () => {
                await selectTeam(formData);
                router.refresh();
              });
            }}
          >
            {teams.map((team) => (
              <option className="text-slate-950" key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </>
      ) : null}
    </form>
  );
}
