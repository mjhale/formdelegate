import { NextRequest } from 'next/server';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import {
  buildSubmissionApiSearchParams,
  parseSubmissionView,
} from '../filterParams';

const messages: Record<string, string> = {
  EXPORT_TOO_LARGE:
    'This export has too many submissions. Narrow it with a form filter or a search, then export again.',
  INVALID_FORM_FILTER: 'The form filter in this address is invalid.',
};

// Downloads what the inbox is showing. The API needs the session's token, so
// the browser asks here and this passes the stream through.
export async function GET(req: NextRequest) {
  const { accessToken, profile, selectedTeam } = await getProfileContext();
  const search = req.nextUrl.searchParams;
  // Another tab may have changed the selected workspace since the inbox loaded.
  const teamId = search.get('teamId') ?? selectedTeam.id;
  if (!profile.memberships.some(({ team }) => team.id === teamId)) {
    return new Response('Workspace not found.', { status: 404 });
  }

  const params = buildSubmissionApiSearchParams({
    page: 1,
    query: search.get('query') ?? '',
    formIds: search.getAll('form[]'),
    delivery: search.get('delivery'),
    view: parseSubmissionView({
      view: search.get('view'),
      review: search.get('review'),
    }),
  });
  params.delete('page');
  params.set('format', search.get('format') === 'json' ? 'json' : 'csv');

  const res = await fetch(
    `${serverApiHost}/v1/teams/${teamId}/submissions/export?${params}`,
    {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok || !res.body) {
    const type = await res
      .json()
      .then((payload) => payload?.error?.type)
      .catch(() => undefined);
    return new Response(
      messages[type] ?? `Unable to export submissions (HTTP ${res.status}).`,
      { status: res.status, headers: { 'Content-Type': 'text/plain' } }
    );
  }

  return new Response(res.body, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Disposition':
        res.headers.get('content-disposition') ?? 'attachment',
      'Content-Type': res.headers.get('content-type') ?? 'text/csv',
    },
  });
}
