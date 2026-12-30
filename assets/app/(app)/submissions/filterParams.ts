// Inbox holds accepted submissions, Needs review holds the ones waiting for
// a decision, and Spam holds the ones caught as spam. Each submission is in
// exactly one of them.
export type SubmissionView = 'inbox' | 'review' | 'spam';

export const viewLabels = {
  inbox: 'Inbox',
  review: 'Needs review',
  spam: 'Spam',
};

export type SubmissionsSearchParams = {
  query?: string;
  view?: string;
  delivery?: string;
  teamId?: string;
  // The old address of the Needs review view.
  review?: string;
  page?: string;
  'form[]'?: string | string[];
};

export function parseSubmissionFormIds(
  searchParams?: SubmissionsSearchParams
): string[] {
  const formParam = searchParams?.['form[]'];
  const formIds = Array.isArray(formParam)
    ? formParam
    : formParam === undefined
      ? []
      : [formParam];

  return [...new Set(formIds)];
}

export function parseSubmissionView(params?: {
  view?: string | null;
  review?: string | null;
}): SubmissionView {
  if (params?.view === 'review' || params?.view === 'spam') return params.view;
  return params?.review === 'true' ? 'review' : 'inbox';
}

// The view of a page address. Inbox is the address without a view.
export function setSubmissionView(
  currentParams: URLSearchParams,
  view: SubmissionView
): URLSearchParams {
  const params = new URLSearchParams(currentParams);
  params.delete('review');
  params.delete('view');
  if (view !== 'inbox') {
    params.set('view', view);
    params.delete('delivery');
    params.delete('teamId');
  }
  params.delete('page');
  return params;
}

export function setFailedDeliveryFilter(
  currentParams: URLSearchParams,
  enabled: boolean
): URLSearchParams {
  const params = new URLSearchParams(currentParams);
  if (enabled) params.set('delivery', 'failed');
  else {
    params.delete('delivery');
    params.delete('teamId');
  }
  params.delete('page');
  return params;
}

export function submissionsHref(params: URLSearchParams): string {
  return params.size ? `/submissions?${params}` : '/submissions';
}

export function buildSubmissionApiSearchParams({
  page,
  query,
  formIds,
  view = 'inbox',
  delivery,
}: {
  page: number;
  query: string;
  formIds: string[];
  view?: SubmissionView;
  delivery?: string | null;
}): URLSearchParams {
  const params = new URLSearchParams({ view, page: page.toString() });

  if (view === 'inbox' && delivery === 'failed') {
    params.set('delivery', delivery);
  }

  if (query) {
    params.set('query', query);
  }

  for (const formId of formIds) {
    params.append('form[]', formId);
  }

  return params;
}

export function searchSubmissionParams(
  currentParams: URLSearchParams,
  term?: string
): URLSearchParams {
  const params = new URLSearchParams(currentParams);

  if (term) {
    params.set('query', term);
  } else {
    params.delete('query');
  }

  params.delete('page');
  return params;
}

export function paginateSubmissionParams(
  currentParams: URLSearchParams,
  requestedPage: number
): URLSearchParams {
  const params = new URLSearchParams(currentParams);

  if (requestedPage > 1) {
    params.set('page', requestedPage.toString());
  } else {
    params.delete('page');
  }

  return params;
}

export function clearSubmissionFormFilters(
  currentParams: URLSearchParams
): URLSearchParams {
  return setSubmissionFormFilters(currentParams, []);
}

export function setSubmissionFormFilters(
  currentParams: URLSearchParams,
  formIds: string[]
): URLSearchParams {
  const params = new URLSearchParams(currentParams);
  params.delete('form[]');

  for (const formId of new Set(formIds)) {
    params.append('form[]', formId);
  }

  params.delete('page');
  return params;
}
