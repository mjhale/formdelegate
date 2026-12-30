'use client';

import type { TeamManagementActionState } from './actions';
import type { ReactNode } from 'react';
import type { Team, TeamInvitation, TeamMembership } from 'types/user';

import { Copy, Plus } from 'lucide-react';
import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';

import { teamManagementAction } from './actions';

import AccountNav from '../../_components/accountNav';
import { appTextLinkClass, initials } from '../../_components/appStyles';
import { Button as ActionButton, ButtonAnchor } from '../../_components/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../_components/card';
import { Input } from '../../_components/input';
import PageHeader, { Tag } from '../../_components/pageHeader';
import SettingRow from '../../_components/settingRow';

const initialState: TeamManagementActionState = {
  errors: {},
  intent: null,
  message: null,
  ok: false,
};

export default function TeamManagement({
  canManageTeam,
  currentUserId,
  invitations,
  memberships,
  selectedTeam,
}: {
  canManageTeam: boolean;
  currentUserId: number;
  invitations: TeamInvitation[];
  memberships: TeamMembership[];
  selectedTeam: Team;
}) {
  const [draftName, setDraftName] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(
    async (previous: TeamManagementActionState, data: FormData) => {
      const result = await teamManagementAction(previous, data);
      if (result.intent === 'rename_team' && result.ok) setDraftName(null);
      return result;
    },
    initialState
  );
  const billingMemberCount = memberships.filter(
    (membership) => membership.is_billing_account
  ).length;
  const teamName = selectedTeam.name || 'Team';
  const [dismissedState, setDismissedState] = useState(state);
  const renameFailed =
    state.intent === 'rename_team' && !state.ok && state !== dismissedState;
  const showRenameForm = canManageTeam && draftName !== null;
  const stopRenaming = () => {
    setDraftName(null);
    setDismissedState(state);
  };

  return (
    <>
      <PageHeader
        title="Team"
        description="Manage the workspace name, members, invitations and roles."
        actions={
          canManageTeam ? (
            <ButtonAnchor variant="primary" href="#team-invitations">
              <Plus aria-hidden="true" />
              Invite member
            </ButtonAnchor>
          ) : null
        }
      />

      <AccountNav />

      {state.message && state !== dismissedState ? (
        <p
          aria-live="polite"
          className={`mt-5 rounded-[10px] border px-3.5 py-3 text-sm ${
            state.ok
              ? 'border-[#cfe3d2] bg-[#eef5ee] text-[#2c6b3d]'
              : 'border-[#f1c4bf] bg-[#fdecea] text-[#8d302b]'
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Workspace details</CardTitle>
          </div>
        </CardHeader>

        <SettingRow
          label={
            showRenameForm ? (
              <label htmlFor="team-name">Workspace name</label>
            ) : (
              'Workspace name'
            )
          }
          hint="Shown in the workspace switcher."
        >
          {showRenameForm ? (
            <form
              action={formAction}
              className="flex w-full max-w-[460px] flex-wrap items-start justify-end gap-2.5"
            >
              <input type="hidden" name="intent" value="rename_team" />
              <Input
                aria-describedby="team-name-error"
                className="flex-[1_1_220px]"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                readOnly={pending}
                id="team-name"
                name="name"
                type="text"
                autoFocus
              />
              <ActionButton
                type="button"
                disabled={pending}
                onClick={stopRenaming}
              >
                Cancel
              </ActionButton>
              <SubmitButton pendingLabel="Saving…" variant="primary">
                Save
              </SubmitButton>
            </form>
          ) : (
            <>
              <span className="text-base">{teamName}</span>
              {canManageTeam ? (
                <ActionButton
                  type="button"
                  onClick={() => setDraftName(teamName)}
                >
                  Rename
                </ActionButton>
              ) : null}
            </>
          )}
          {showRenameForm && renameFailed ? (
            <FieldErrors errors={state.errors.name} id="team-name-error" />
          ) : null}
        </SettingRow>

        <SettingRow
          label="Workspace ID"
          hint="Used in API and support requests."
        >
          <code className="min-w-0 font-mono text-meta [overflow-wrap:anywhere]">
            {selectedTeam.id}
          </code>
          <CopyTextButton label="Copy workspace ID" value={selectedTeam.id} />
        </SettingRow>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Members</CardTitle>
            <CardDescription>
              {memberships.length.toLocaleString()}{' '}
              {memberships.length === 1 ? 'member has' : 'members have'} access.
            </CardDescription>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table role="table" className={tableClass}>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  Member
                </th>
                <th role="columnheader" scope="col">
                  Role
                </th>
                {canManageTeam ? (
                  <th role="columnheader" scope="col">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {memberships.map((membership) => (
                <MemberRow
                  billingMemberCount={billingMemberCount}
                  canManageTeam={canManageTeam}
                  currentUserId={currentUserId}
                  formAction={formAction}
                  key={membership.id}
                  membership={membership}
                  membershipCount={memberships.length}
                />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {canManageTeam ? (
        <Card className="mt-4 scroll-mt-20" id="team-invitations">
          <CardHeader>
            <div>
              <CardTitle>Invitations</CardTitle>
            </div>
          </CardHeader>
          <div className="px-5 py-[18px]">
            <form action={formAction}>
              <input type="hidden" name="intent" value="invite_member" />
              <label
                className="mb-1.5 block font-medium"
                htmlFor="invitation-email"
              >
                Email address
              </label>
              <div className="flex max-w-[540px] flex-wrap items-start gap-2.5">
                <Input
                  aria-describedby="invitation-email-error"
                  className="flex-[1_1_240px]"
                  id="invitation-email"
                  name="email"
                  placeholder="name@example.com"
                  type="email"
                />
                <SubmitButton pendingLabel="Sending…" variant="primary">
                  Send invite
                </SubmitButton>
              </div>
              {state.intent === 'invite_member' ? (
                <FieldErrors
                  errors={state.errors.email}
                  id="invitation-email-error"
                />
              ) : null}
            </form>
          </div>

          {invitations.length > 0 ? (
            <div className="overflow-x-auto">
              <table role="table" className={tableClass}>
                <thead role="rowgroup">
                  <tr role="row">
                    <th role="columnheader" scope="col">
                      Email
                    </th>
                    <th role="columnheader" scope="col">
                      Invited by
                    </th>
                    <th role="columnheader" scope="col">
                      Expires
                    </th>
                    <th role="columnheader" scope="col">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {invitations.map((invitation) => (
                    <InvitationRow
                      formAction={formAction}
                      invitation={invitation}
                      key={invitation.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="border-t border-fd-line px-5 py-4 text-sm text-fd-slate">
              No pending invitations. New ones appear here until your teammates
              accept them.
            </p>
          )}
        </Card>
      ) : null}
    </>
  );
}

// On phones each row stacks: the first cell on its own line, then the rest
// with the actions pushed to the right, so nothing scrolls out of view.
const tableClass = [
  'w-full min-w-[520px] [&_td]:[overflow-wrap:anywhere] max-sm:[&_td]:min-w-0 [border-collapse:collapse] [&_td:last-child]:text-right [&_td]:border-t [&_td]:border-fd-line [&_td]:px-5 [&_td]:py-3 [&_td]:align-middle [&_th:last-child]:text-right [&_th]:px-5 [&_th]:py-3 [&_th]:text-left [&_th]:font-medium [&_th]:text-xs [&_th]:uppercase [&_th]:tracking-[0.06em] [&_th]:text-fd-slate',
  'max-sm:block max-sm:min-w-0 max-sm:[&_tbody]:block max-sm:[&_thead]:sr-only',
  'max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:items-center max-sm:[&_tr]:gap-x-4 max-sm:[&_tr]:gap-y-1.5 max-sm:[&_tr]:border-t max-sm:[&_tr]:border-fd-line max-sm:[&_tr]:px-5 max-sm:[&_tr]:py-3',
  'max-sm:[&_td:first-child]:basis-full max-sm:[&_td:last-child]:ml-auto max-sm:[&_td]:border-0 max-sm:[&_td]:p-0',
].join(' ');

// A text-styled button for row actions such as Remove and Cancel.
const rowActionClass = `${appTextLinkClass} cursor-pointer disabled:cursor-not-allowed disabled:opacity-45`;

function CopyTextButton({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      aria-label={label}
      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-2 font-medium hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
        } catch {
          setCopied(false);
        }
      }}
    >
      <Copy aria-hidden="true" className="size-4" />
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

function MemberRow({
  billingMemberCount,
  canManageTeam,
  currentUserId,
  formAction,
  membership,
  membershipCount,
}: {
  billingMemberCount: number;
  canManageTeam: boolean;
  currentUserId: number;
  formAction: (payload: FormData) => void;
  membership: TeamMembership;
  membershipCount: number;
}) {
  const isCurrentUser = membership.user.id === currentUserId;
  const canChangeRole =
    canManageTeam && (!membership.is_billing_account || billingMemberCount > 1);
  const canRemove =
    canManageTeam &&
    membershipCount > 1 &&
    (!membership.is_billing_account || billingMemberCount > 1);

  return (
    <tr role="row">
      <td role="cell">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-[34px] shrink-0 place-items-center rounded-full bg-fd-peach text-xs font-semibold"
          >
            {initials(membership.user.name || membership.user.email)}
          </span>
          <div className="min-w-0">
            <div className="font-semibold">
              {membership.user.name || membership.user.email}
              {isCurrentUser ? (
                <span className="font-normal text-[#3b4658]"> (you)</span>
              ) : null}
            </div>
            <div className="text-meta text-fd-slate">
              {membership.user.email}
            </div>
          </div>
        </div>
      </td>
      <td role="cell">
        <Tag>{membership.is_billing_account ? 'Billing admin' : 'Member'}</Tag>
      </td>
      {canManageTeam ? (
        <td role="cell">
          <div className="flex flex-wrap justify-end gap-x-5">
            {canChangeRole ? (
              <form action={formAction}>
                <input type="hidden" name="intent" value="update_membership" />
                <input
                  type="hidden"
                  name="membership_id"
                  value={membership.id}
                />
                <input
                  type="hidden"
                  name="is_billing_account"
                  value={membership.is_billing_account ? 'false' : 'true'}
                />
                <SubmitButton pendingLabel="Updating…" variant="link">
                  {membership.is_billing_account
                    ? 'Remove admin'
                    : 'Make admin'}
                </SubmitButton>
              </form>
            ) : null}
            {canRemove ? (
              <form action={formAction}>
                <input type="hidden" name="intent" value="remove_membership" />
                <input
                  type="hidden"
                  name="membership_id"
                  value={membership.id}
                />
                <SubmitButton pendingLabel="Removing…" variant="link">
                  Remove
                </SubmitButton>
              </form>
            ) : null}
          </div>
        </td>
      ) : null}
    </tr>
  );
}

function InvitationRow({
  formAction,
  invitation,
}: {
  formAction: (payload: FormData) => void;
  invitation: TeamInvitation;
}) {
  return (
    <tr role="row">
      <td role="cell" className="[overflow-wrap:anywhere]">
        {invitation.email}
      </td>
      <td role="cell">
        <span className="sm:hidden" aria-hidden="true">
          Invited by{' '}
        </span>
        {invitation.inviter?.name || invitation.inviter?.email || 'Unknown'}
      </td>
      <td role="cell" className="tabular-nums text-meta">
        <span className="sm:hidden" aria-hidden="true">
          Expires{' '}
        </span>
        {formatDate(invitation.expires_at)}
      </td>
      <td role="cell">
        <form action={formAction}>
          <input type="hidden" name="intent" value="cancel_invitation" />
          <input type="hidden" name="invitation_id" value={invitation.id} />
          <SubmitButton pendingLabel="Cancelling…" variant="link">
            Cancel
          </SubmitButton>
        </form>
      </td>
    </tr>
  );
}

function SubmitButton({
  children,
  pendingLabel,
  variant,
}: {
  children: ReactNode;
  pendingLabel: string;
  variant: 'link' | 'primary';
}) {
  const { pending } = useFormStatus();

  if (variant === 'link') {
    return (
      <button className={rowActionClass} disabled={pending} type="submit">
        {pending ? pendingLabel : children}
      </button>
    );
  }

  return (
    <ActionButton variant="primary" disabled={pending} type="submit">
      {pending ? pendingLabel : children}
    </ActionButton>
  );
}

function FieldErrors({ errors, id }: { errors?: string[]; id: string }) {
  if (!errors?.length) return null;

  return (
    <div
      aria-live="polite"
      className="mt-1.5 basis-full text-sm text-[#b3261e]"
      id={id}
    >
      {errors.map((error) => (
        <p key={error}>{error}</p>
      ))}
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}
