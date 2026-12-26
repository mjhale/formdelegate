'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { formsCacheTag } from 'utils/cacheTags';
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
  const ids = [...new Set(formData.getAll('submissionSelect').map(String))];
  // Limit concurrent requests even if a caller submits more than one page.
  const review = async (value: string) => {
    const response = await fetch(
      `${serverApiHost}/v1/teams/${teamId}/submissions/${encodeURIComponent(value)}/${verdict}`,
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
  };
  for (let i = 0; i < ids.length; i += 5) {
    await Promise.all(ids.slice(i, i + 5).map(review));
  }
  revalidatePath('/submissions', 'layout');
}

// Permanent: the API removes the submissions and their files. A page that
// shows only the deleted submission names where to go afterwards.
export async function deleteSelected(
  teamId: string,
  redirectTo: '/submissions' | null,
  formData: FormData
) {
  const { accessToken, profile } = await getProfileContext();
  assertTeamMembership(profile, teamId);
  const ids = [...new Set(formData.getAll('submissionSelect').map(String))];
  // The API takes up to 100 ids in one request.
  for (let i = 0; i < ids.length; i += 100) {
    const response = await fetch(
      `${serverApiHost}/v1/teams/${teamId}/submissions/bulk-delete`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ ids: ids.slice(i, i + 100) }),
      }
    );
    if (!response.ok)
      throw new Error(
        `Unable to delete submissions (HTTP ${response.status}).`
      );
  }
  updateTag(formsCacheTag(teamId));
  revalidatePath('/submissions', 'layout');
  if (redirectTo === '/submissions') redirect('/submissions');
}

export async function markSelectedAsSpam(teamId: string, formData: FormData) {
  await moderate('spam', teamId, formData);
}
export async function markSelectedAsHam(teamId: string, formData: FormData) {
  await moderate('ham', teamId, formData);
}

// Read state belongs to the signed-in member, not the workspace.
export async function markRead(teamId: string, ids: string[], read: boolean) {
  const { accessToken, profile } = await getProfileContext();
  assertTeamMembership(profile, teamId);
  const response = await fetch(
    `${serverApiHost}/v1/teams/${teamId}/submissions/read`,
    {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ ids, read }),
    }
  );
  if (!response.ok)
    throw new Error(`Unable to update read state (HTTP ${response.status}).`);
  revalidatePath('/submissions', 'layout');
}
