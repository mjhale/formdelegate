'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  assertTeamMembership,
  AUTH_COOKIES,
  fetchSignedInProfile,
  setCurrentTeamCookie,
} from 'utils/profile';

export async function logoutUser() {
  const cookieStore = await cookies();
  AUTH_COOKIES.forEach((name) => cookieStore.delete(name));

  redirect('/');
}

export async function selectTeam(formData: FormData) {
  const teamId = formData.get('team_id')?.toString();
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  const userId = cookieStore.get('user_id')?.value;

  if (!teamId) {
    throw new Error('Unable to select team.');
  }

  const profile = await fetchSignedInProfile(accessToken, userId);
  assertTeamMembership(profile, teamId);
  await setCurrentTeamCookie(teamId);

  revalidatePath('/', 'layout');
}
