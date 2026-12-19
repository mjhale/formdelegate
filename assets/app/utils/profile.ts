import type { Membership, Profile, Team } from 'types/user';

import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { profileCacheTag, teamCacheTag } from './cacheTags';
import { serverApiHost } from './serverApiHost';

export const CURRENT_TEAM_COOKIE = 'current_team_id';
export const AUTH_COOKIES = ['access_token', 'user_id', CURRENT_TEAM_COOKIE];
// Clears the auth cookies and sends the visitor to the login page.
export const SESSION_EXPIRED_PATH = '/session-expired';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export async function expiredSessionUrl() {
  const destination = (await headers()).get('x-fd-destination');
  return destination
    ? `${SESSION_EXPIRED_PATH}?${new URLSearchParams({ destination })}`
    : SESSION_EXPIRED_PATH;
}

export interface ProfileContext {
  accessToken: string;
  profile: Profile;
  selectedMembership: Membership;
  selectedTeam: Team;
  userId: string;
}

type PrivateProfileContext = Omit<ProfileContext, 'accessToken'>;

// Errors don't keep their class across a cache boundary, so the cached
// lookup reports a rejected sign-in as a value instead of throwing.
type PrivateProfileResult =
  { status: 'ok'; context: PrivateProfileContext } | { status: 'expired' };

/** The API rejected the access token: it expired or is no longer valid. */
export class ExpiredSessionError extends Error {
  constructor() {
    super('The sign-in is no longer valid.');
    this.name = 'ExpiredSessionError';
  }
}

export async function setCurrentTeamCookie(teamId: string) {
  (await cookies()).set({
    name: CURRENT_TEAM_COOKIE,
    value: teamId,
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV !== 'development',
  });
}

export async function fetchProfile(
  accessToken: string,
  userId: string
): Promise<Profile> {
  const res = await fetch(`${serverApiHost}/v1/users/${userId}`, {
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new ExpiredSessionError();
  }

  if (!res.ok) {
    throw new Error('Unable to fetch user profile.');
  }

  const { data } = await res.json();

  return data;
}

/**
 * Fetches the signed-in user's profile, sending them to sign in again when
 * the API rejects their access token. Use in pages and server actions.
 */
export async function fetchSignedInProfile(
  accessToken: string | undefined,
  userId: string | undefined
): Promise<Profile> {
  if (!accessToken || !userId) {
    redirect(await expiredSessionUrl());
  }

  try {
    return await fetchProfile(accessToken, userId);
  } catch (error) {
    if (error instanceof ExpiredSessionError) {
      redirect(await expiredSessionUrl());
    }

    throw error;
  }
}

async function getPrivateProfileContext(): Promise<PrivateProfileResult> {
  'use cache: private';
  cacheLife({ stale: 60 * 5 });

  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  const userId = cookieStore.get('user_id')?.value;

  if (!accessToken || !userId) {
    return { status: 'expired' };
  }

  let profile: Profile;

  try {
    profile = await fetchProfile(accessToken, userId);
  } catch (error) {
    if (error instanceof ExpiredSessionError) {
      return { status: 'expired' };
    }

    throw error;
  }

  const selectedTeamId = cookieStore.get(CURRENT_TEAM_COOKIE)?.value;

  const selectedMembership =
    (selectedTeamId &&
      profile.memberships.find(
        (membership) => membership.team.id === selectedTeamId
      )) ||
    (profile.current_team &&
      profile.memberships.find(
        (membership) => membership.team.id === profile.current_team?.id
      )) ||
    profile.memberships[0];

  if (!selectedMembership) {
    throw new Error('Authenticated user does not belong to a team.');
  }

  cacheTag(profileCacheTag(userId), teamCacheTag(selectedMembership.team.id));

  return {
    status: 'ok',
    context: {
      profile,
      selectedMembership,
      selectedTeam: selectedMembership.team,
      userId,
    },
  };
}

export const getProfileContext = cache(async (): Promise<ProfileContext> => {
  const accessToken = (await cookies()).get('access_token')?.value;

  if (!accessToken) {
    redirect(await expiredSessionUrl());
  }

  const result = await getPrivateProfileContext();

  if (result.status === 'expired') {
    redirect(await expiredSessionUrl());
  }

  return {
    ...result.context,
    accessToken,
  };
});

export function assertTeamMembership(profile: Profile, teamId: string) {
  const membership = profile.memberships.find(
    (membership) => membership.team.id === teamId
  );

  if (!membership) {
    throw new Error('Selected team is not available to the current user.');
  }

  return membership;
}
