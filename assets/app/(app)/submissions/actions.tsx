'use server';

import { revalidatePath } from 'next/cache';
import { assertTeamMembership, getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

async function moderate(
  verdict: 'spam' | 'ham',
  teamId: string,
  formData: FormData
) {
  const { accessToken, profile } = await getProfileContext();
  // A notification can belong to a different workspace than the current one.
  assertTeamMembership(profile, teamId);
  for (const value of formData.getAll('submissionSelect')) {
    const response = await fetch(
      `${serverApiHost}/v1/teams/${teamId}/submissions/${encodeURIComponent(String(value))}/${verdict}`,
      {
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (!response.ok)
      throw new Error(`Unable to review submission (HTTP ${response.status}).`);
  }
  revalidatePath('/submissions', 'layout');
}

export async function markSelectedAsSpam(teamId: string, formData: FormData) {
  await moderate('spam', teamId, formData);
}
export async function markSelectedAsHam(teamId: string, formData: FormData) {
  await moderate('ham', teamId, formData);
}
