'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { formsCacheTag } from 'utils/cacheTags';
import { assertTeamMembership, getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';
import { submissionApiErrorType } from './submissionResponse';

// Return only our own messages. A queued retry has an empty 202 response.
export async function retryDelivery(
  teamId: string,
  submissionId: string,
  deliveryId: number
): Promise<string | null> {
  const { accessToken, profile } = await getProfileContext();
  assertTeamMembership(profile, teamId);
  if (
    !z.uuid().safeParse(submissionId).success ||
    !Number.isSafeInteger(deliveryId) ||
    deliveryId <= 0
  ) {
    return 'This delivery is unavailable.';
  }

  const response = await fetch(
    `${serverApiHost}/v1/teams/${teamId}/submissions/${submissionId}/deliveries/${deliveryId}/retry`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (response.status === 202) {
    updateTag(formsCacheTag(teamId));
    revalidatePath('/submissions', 'layout');
    return null;
  }
  if (response.status === 409 || response.status === 404) {
    revalidatePath('/submissions', 'layout');
  }
  if (response.status === 401 || response.status === 403)
    return 'You no longer have access to retry this delivery.';

  switch (submissionApiErrorType(await response.json().catch(() => null))) {
    case 'DELIVERY_NOT_FAILED':
      return 'This delivery is no longer in the failed state.';
    case 'SUBMISSION_HELD':
      return 'Delivery is on hold until the submission is approved.';
    case 'INTEGRATION_REMOVED':
      return 'This destination has been removed.';
    case 'INTEGRATION_DISABLED':
      return 'Enable this destination before retrying.';
    case 'PAGE_NOT_FOUND':
      return 'This delivery is no longer available.';
    case 'DELIVERY_RETRY_UNAVAILABLE':
      return 'We couldn’t queue the retry. Try again later.';
    default:
      return 'We couldn’t confirm the retry. Refresh to check the delivery status.';
  }
}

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
