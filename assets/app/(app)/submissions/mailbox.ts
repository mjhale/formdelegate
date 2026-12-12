import 'server-only';
import { cache } from 'react';
import { cacheLife, cacheTag } from 'next/cache';
import { formsCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';
import type { FormFilterMetadata } from './formFilterSummary';

async function fetchFormNames(): Promise<FormFilterMetadata[] | undefined> {
  'use cache: private';
  cacheLife({ stale: 60 * 5 });
  const { accessToken, selectedTeam } = await getProfileContext();
  cacheTag(formsCacheTag(selectedTeam.id));
  const response = await fetch(
    `${serverApiHost}/v1/teams/${selectedTeam.id}/forms`,
    {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!response.ok) return undefined;
  const { data } = await response.json();
  return data.map(({ id, name }: FormFilterMetadata) => ({ id, name }));
}

// An unavailable filter or badge should never block the app shell.
export const getFormNames = cache(async () =>
  fetchFormNames().catch(() => {
    console.error('Unable to load form names.');
    return undefined;
  })
);

export const getReviewCount = cache(async (): Promise<number | undefined> => {
  const { accessToken, selectedTeam } = await getProfileContext();
  try {
    const response = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/submissions?summary=review`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (!response.ok) return undefined;
    const { count } = await response.json();
    return typeof count === 'number' ? count : undefined;
  } catch {
    return undefined;
  }
});
