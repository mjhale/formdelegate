import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { signIn } from './member';

const workshopId = '10101010-1010-4010-8010-101010101010';
const deliveryToken = () => `e2e-token-member-regular-delivery-${randomUUID()}`;

test('a member can filter failed deliveries, export the matches and queue one retry', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, deliveryToken());
  await page.goto(`/submissions?form[]=${workshopId}`);
  const row = page.getByRole('button', { name: /Mina Castillo/ });
  const other = page.getByRole('button', { name: /Mina Patel/ });
  const former = page.getByRole('button', { name: /Former customer/ });
  await expect(row.getByText('Delivery failed')).toBeVisible();
  await expect(other).toBeVisible();
  await expect(other.getByText('Delivery failed')).toHaveCount(0);
  await expect(former.getByText('Delivery failed')).toBeVisible();
  const filter = page.getByRole('button', { name: 'Failed deliveries' });
  await page.getByRole('button', { name: 'Search inbox' }).click();
  const search = page.getByRole('searchbox', { name: 'Search submissions' });
  // Toggle without waiting for the search debounce to commit the new query.
  await search.fill('Mina');
  await filter.click();
  await expect(filter).toHaveAttribute('aria-pressed', 'true');
  await expect(search).toHaveValue('Mina');
  await expect(former).toHaveCount(0);
  await expect(other).toHaveCount(0);
  const params = new URL(page.url()).searchParams;
  expect(params.get('delivery')).toBe('failed');
  expect(params.get('form[]')).toBe(workshopId);
  expect(params.get('query')).toBe('Mina');

  const link = page.getByRole('link', {
    name: 'Export these submissions as CSV',
  });
  const csv = await context.request.get(await link.getAttribute('href'));
  expect(await csv.text()).toBe(
    'Submission ID,Sender\r\n20202020-2020-4020-8020-202020202020,Mina Castillo\r\n'
  );
  const log = page.getByRole('region', { name: 'Delivery', exact: true });
  await expect(log.getByRole('listitem')).toHaveCount(4);
  for (const state of ['Failed', 'Delivered', 'Retrying', 'Pending']) {
    await expect(log.getByText(state, { exact: true })).toBeVisible();
  }
  await expect(log.getByText(/HTTP 503.*Retries exhausted/)).toBeVisible();
  await expect(log.getByText(/Request timed out/)).toBeVisible();
  await expect(log.getByRole('button')).toHaveCount(1);

  // Wait for auto-read to settle before holding the next server action.
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(
    nav.getByRole('link', { name: 'Inbox', exact: true })
  ).toBeVisible();
  const queue = Promise.withResolvers<void>();
  await page.route('**/submissions*', async (route) => {
    if (route.request().method() === 'POST') await queue.promise;
    await route.continue();
  });
  const retry = log.getByRole('button', {
    name: 'Retry delivery using current settings for hooks.example.test',
  });
  try {
    await retry.click();
    await expect(retry).toBeDisabled();
  } finally {
    queue.resolve();
  }
  await expect(
    page.getByText('Retry queued using current integration settings.')
  ).toBeVisible();
  await expect(page.getByText('No matching submissions')).toBeVisible();
  await filter.click();
  await expect(filter).toHaveAttribute('aria-pressed', 'false');
  await expect(row).toBeVisible();
  await expect(row.getByText('Delivery failed')).toHaveCount(0);
  await expect(log.getByText('Retrying', { exact: true })).toHaveCount(2);
  await expect(log.getByText('Delivered', { exact: true })).toHaveCount(1);
  await expect(log.getByRole('button')).toHaveCount(0);
});

test('an edited destination uses its current label and retry feedback survives the last page', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(
    context,
    baseURL!,
    `e2e-token-member-paged-delivery-${randomUUID()}`
  );
  await page.goto('/submissions?delivery=failed&query=places&page=2');
  const log = page.getByRole('region', { name: 'Delivery', exact: true });
  await expect(
    log.getByText(/Last attempt to hooks.example.test/)
  ).toBeVisible();
  await expect(
    log.getByText(/Retry uses the current settings for updated.example.test/)
  ).toBeVisible();
  // This page has nothing to auto-read, so wait for the button's handler.
  const retry = log.getByRole('button', {
    name: 'Retry delivery using current settings for updated.example.test',
  });
  await expect
    .poll(() =>
      retry.evaluate((el) =>
        Object.keys(el).some((key) => key.startsWith('__reactProps'))
      )
    )
    .toBe(true);
  await retry.click();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has('page') &&
      url.searchParams.get('delivery') === 'failed'
  );
  await expect(
    page.getByText('Retry queued using current integration settings.')
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0);
});

test('a retry notice stays in its workspace during an immediate team switch', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, deliveryToken());
  // Keep the notice inside its five-second redirect window on slow runs.
  await page.clock.setFixedTime(Date.now());
  await page.goto('/submissions?delivery=failed');
  // Wait for auto-read to settle so the click reaches a hydrated button.
  await expect(
    page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: 'Inbox', exact: true })
  ).toBeVisible();
  await page.getByRole('button', { name: /Retry delivery/ }).click();
  const notice = page.getByText(
    'Retry queued using current integration settings.'
  );
  await expect(notice).toBeVisible();

  await page.getByText('E2E Member', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Workspace' }).selectOption({
    label: 'Notifications team',
  });
  await expect(
    page.getByRole('button', { name: /Message for the notifications team/ })
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test('phone filters and delivery history respect removed, disabled and held destinations', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, deliveryToken());
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/submissions?delivery=failed');
  const filter = page.getByRole('button', { name: 'Failed deliveries' });
  await expect(filter).toBeVisible();
  await expect(
    page.getByText('Please verify your email address')
  ).toBeVisible();
  const first = page.getByRole('button', { name: /Mina Castillo/ });
  await first.scrollIntoViewIfNeeded();
  await expect(first).toBeInViewport();

  await page.setViewportSize({ width: 320, height: 740 });
  await expect(filter).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: /Former customer/ }).click();
  const log = page.getByRole('region', { name: 'Delivery', exact: true });
  await expect(log.getByText(/removed.example.test/)).toBeVisible();
  await expect(log.getByText(/disabled.example.test/)).toBeVisible();
  await expect(log.getByText('Failed', { exact: true })).toHaveCount(2);
  await expect(log.getByRole('button')).toHaveCount(0);
  expect(await log.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true
  );
  await page.getByRole('button', { name: 'Back to inbox' }).click();
  await page.getByRole('button', { name: /Needs review/ }).click();
  await expect(page).toHaveURL(/view=review/);
  expect(new URL(page.url()).searchParams.has('delivery')).toBe(false);
  await expect(filter).toHaveCount(0);
  await page.getByRole('button', { name: /Growth Partners/ }).click();
  await expect(log.getByText('Held', { exact: true })).toBeVisible();
  await expect(log.getByRole('button')).toHaveCount(0);
});

test('a retry from another tab invalidates the stale button and refreshes the reader', async ({
  page,
  context,
  baseURL,
}) => {
  const token = await signIn(context, baseURL!, deliveryToken());
  await page.goto('/submissions');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(
    nav.getByRole('link', { name: 'Inbox', exact: true })
  ).toBeVisible();
  const log = page.getByRole('region', { name: 'Delivery', exact: true });
  const retry = log.getByRole('button', { name: /Retry delivery/ });
  await expect(retry).toBeEnabled();
  const queued = await context.request.post(
    'http://127.0.0.1:3101/v1/teams/team-e2e/submissions/20202020-2020-4020-8020-202020202020/deliveries/42/retry',
    { headers: { Authorization: `Bearer ${token}` } }
  );
  expect(queued.status()).toBe(202);
  await retry.click();
  await expect(log.getByRole('alert')).toHaveText(
    'This delivery is no longer in the failed state.'
  );
  await expect(retry).toHaveCount(0);
  await expect(log.getByText('Retrying', { exact: true })).toHaveCount(2);
});

test('a queue outage keeps the failure visible and retry available', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(
    context,
    baseURL!,
    `e2e-token-member-delivery-unavailable-${randomUUID()}`
  );
  await page.goto('/submissions');
  const log = page.getByRole('region', { name: 'Delivery', exact: true });
  const retry = log.getByRole('button', { name: /Retry delivery/ });
  // Wait for auto-read to settle so the click reaches a hydrated button.
  await expect(
    page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: 'Inbox', exact: true })
  ).toBeVisible();
  await retry.click();
  await expect(log.getByRole('alert')).toHaveText(
    'We couldn’t queue the retry. Try again later.'
  );
  await expect(retry).toBeEnabled();
  await expect(log.getByText('Failed', { exact: true })).toBeVisible();
});

test('form activity lists success and failure separately, including unused destinations', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, deliveryToken());
  await page.goto(`/forms/${workshopId}/edit`);
  const history = page.getByRole('region', { name: 'Delivery history' });
  const row = (label: string) =>
    history.getByRole('listitem').filter({ hasText: label });
  const webhook = row('hooks.example.test');
  await expect(webhook.getByText('Last success').locator('..')).toContainText(
    'None recorded'
  );
  await expect(webhook.locator('time')).toHaveAttribute(
    'datetime',
    '2026-12-01T12:15:00.000000Z'
  );
  const email = row('Resend');
  await expect(email.getByText('Last failure').locator('..')).toContainText(
    'None recorded'
  );
  await expect(email.locator('time')).toHaveAttribute(
    'datetime',
    '2026-12-01T10:00:05.000000Z'
  );
  await expect(row('new.example.test').getByText('None recorded')).toHaveCount(
    2
  );
  await expect(row('removed.example.test')).toHaveCount(0);
});

test('mobile inbox, reader and forms use the space for the active page', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/submissions');
  const main = page.getByRole('main');
  const row = page.getByRole('button', { name: /Mina Castillo/ });
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await expect(row.getByText('Unread')).toBeVisible();
  await expect(
    page.getByText('Please verify your email address')
  ).toBeVisible();
  await expect(main).toHaveCSS('padding-left', '0px');
  await expect(
    page.getByRole('button', { name: /Growth Partners/ })
  ).toHaveCount(0);
  await page.getByRole('button', { name: /Needs review/ }).click();
  await expect(page).toHaveURL(/view=review/);
  await expect(
    page.getByRole('button', { name: /Growth Partners/ })
  ).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'Spam', exact: true }).click();
  await expect(page).toHaveURL(/view=spam/);
  await expect(page.getByRole('heading', { name: 'No spam' })).toBeVisible();
  await page.getByRole('button', { name: /^Inbox( \d+)?$/ }).click();
  await row.click();
  await expect(
    page.getByRole('heading', { name: 'Mina Castillo' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to inbox' }).click();
  await expect(row).toBeFocused();
  await expect(row.getByText('Unread')).toHaveCount(0);
  await page.getByRole('link', { name: 'Forms', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Settings for Workshop' })
  ).toBeVisible();
  await expect(main).not.toHaveCSS('padding-left', '0px');
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await page.getByRole('link', { name: /^Inbox( \d+)?$/ }).click();
  await expect(row).toBeVisible();
  await expect(main).toHaveCSS('padding-left', '0px');
  await expect(page.getByRole('contentinfo')).toBeHidden();
});

test('desktop auto-read, explicit unread and bulk toggles survive revalidation', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/submissions');
  const row = page.getByRole('button', { name: /Mina Castillo/ });
  const sections = page.getByRole('navigation', { name: 'Sections' });
  const read = sections.getByRole('link', { name: 'Inbox', exact: true });
  const unread = sections.getByRole('link', { name: /^Inbox\s*1$/ });
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await expect(read).toBeVisible();
  await page.getByRole('button', { name: 'Mark unread' }).click();
  await expect(row.getByText('Unread')).toBeVisible();
  await expect(unread).toBeVisible();
  async function bulk(label: string) {
    await page.getByRole('button', { name: 'Select submissions' }).click();
    await page
      .getByRole('checkbox', { name: /Select submission from Mina/ })
      .check();
    await page
      .getByRole('button', { name: label, exact: true })
      .first()
      .click();
  }
  await bulk('Mark read');
  await expect(read).toBeVisible();
  await page.reload();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await bulk('Mark unread');
  await expect(unread).toBeVisible();
  await expect(row.getByText('Unread')).toBeVisible();
  await row.click();
  await expect(read).toBeVisible();
});

test('moderation moves mail between views and approval reads it for the reviewer', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/submissions?view=review');
  // Wait for the desktop reader to select the row after hydration.
  const approved = page.getByRole('button', { name: /Growth Partners/ });
  await expect(approved).toHaveAttribute('aria-pressed', 'true');
  const review = page.getByRole('region', { name: 'Spam review' });
  await expect(
    review.getByText(/A reviewer marked a matching submission/)
  ).toBeVisible();
  await expect(review.getByText(/Delivery is on hold/)).toBeVisible();

  // Keep the action in flight while checking both competing verdicts.
  const approval = Promise.withResolvers<void>();
  await page.route('**/submissions*', async (route) => {
    if (route.request().method() === 'POST') await approval.promise;
    await route.continue();
  });
  const approve = page.getByRole('button', { name: 'Approve' });
  try {
    await approve.click();
    await expect(approve).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Mark as spam' })
    ).toBeDisabled();
  } finally {
    approval.resolve();
  }
  await expect(page.getByText('All caught up')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await nav.getByRole('link', { name: /^Inbox/ }).click();
  await expect(approved).toBeVisible();
  await expect(approved.getByText('Unread')).toHaveCount(0);
  await approved.click();
  await page.getByText('All submitted fields', { exact: true }).click();
  await page
    .getByText('Sender details and spam check', { exact: true })
    .click();
  await expect(review.getByText('Original spam check')).toBeVisible();
  await expect(
    review.getByText(/A reviewer marked a matching submission/)
  ).toBeVisible();
  await expect(review.getByText(/Delivery is on hold/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Select submissions' }).click();
  await page.getByRole('checkbox', { name: /Select all submissions/ }).check();
  await page.getByRole('button', { name: 'Mark as spam' }).first().click();
  await expect(page.getByText('No submissions to show')).toBeVisible();
  await nav.getByRole('link', { name: /^Spam/ }).click();
  await expect(approved).toBeVisible();
  await page.getByRole('button', { name: 'Not spam' }).click();
  await expect(
    page.getByRole('heading', { name: 'Growth Partners' })
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: 'Inbox', exact: true })
  ).toBeVisible();
});

test('sidebar keeps search and form filters when switching views', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/submissions?query=prize');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await nav.getByRole('link', { name: /Workshop/ }).click();
  await expect(page).toHaveURL(/form%5B%5D=/);
  await nav.getByRole('link', { name: /Needs review/ }).click();
  await expect(
    page.getByRole('button', { name: /Growth Partners/ })
  ).toBeVisible();
  const params = new URL(page.url()).searchParams;
  expect(params.get('query')).toBe('prize');
  expect(params.get('form[]')).toBe('10101010-1010-4010-8010-101010101010');
  await expect(page.getByText('End of results')).toBeVisible();
});

test('CSV follows the displayed filters and workspace after a team switch in another tab', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  const forms = [
    '10101010-1010-4010-8010-101010101010',
    '50505050-5050-4050-8050-505050505050',
  ];
  await page.goto(
    `/submissions?view=review&query=prize&form[]=${forms[0]}&form[]=${forms[1]}&page=1&format=json`
  );
  const link = page.getByRole('link', {
    name: 'Export these submissions as CSV',
  });
  await expect(link).toBeVisible();
  const { searchParams } = new URL(await link.getAttribute('href'), baseURL);
  expect(searchParams.get('teamId')).toBe('team-e2e');
  expect(searchParams.get('view')).toBe('review');
  expect(searchParams.get('query')).toBe('prize');
  expect(searchParams.getAll('form[]')).toEqual(forms);
  expect(searchParams.has('page')).toBe(false);
  expect(searchParams.get('format')).not.toBe('json');

  await context.addCookies([
    {
      name: 'current_team_id',
      value: '30303030-3030-4030-8030-303030303030',
      url: baseURL!,
    },
  ]);
  const pending = page.waitForEvent('download');
  await link.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('submissions.csv');
  expect(await readFile(await download.path(), 'utf8')).toBe(
    'Submission ID,Sender\r\n30303030-3030-4030-8030-303030303030,Growth Partners\r\n'
  );
  const unavailable = await context.request.get(
    '/submissions/export?teamId=former-team'
  );
  expect(unavailable.status()).toBe(404);
  expect(unavailable.headers()['content-disposition']).toBeUndefined();
});

test('a narrow paged inbox confirms deletion and keeps unselected mail', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, `e2e-token-member-paged-${randomUUID()}`);
  await page.setViewportSize({ width: 896, height: 900 });
  await page.goto('/submissions');
  const select = page.getByRole('button', { name: 'Select submissions' });
  await expect(
    page.getByRole('button', { name: /Mina Castillo/ })
  ).toHaveAttribute('aria-pressed', 'true');
  await select.click();
  // The checked submission differs from the one open in the reader.
  const guest = page.getByRole('checkbox', {
    name: 'Select submission from Guest 1',
    exact: true,
  });
  await guest.check();
  const canceled = page.waitForEvent('dialog');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page
    .getByRole('button', { name: 'Delete 1 selected submission', exact: true })
    .click();
  expect((await canceled).message()).toMatch(
    /1 selected submission.*cannot be undone/
  );
  await expect(guest).toBeChecked();

  const all = page.getByRole('checkbox', { name: /Select all submissions/ });
  await all.check();
  const remove = page.getByRole('button', {
    name: 'Delete 15 selected submissions',
  });
  await expect(remove).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next page' })).toBeVisible();
  expect(
    await select.evaluate(
      ({ parentElement }) =>
        parentElement.scrollWidth <= parentElement.clientWidth
    )
  ).toBe(true);

  const bulk = page.waitForEvent('dialog');
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  expect((await bulk).message()).toMatch(/15 submissions.*cannot be undone/);
  await expect(select).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /Guest 15/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: /Guest 15/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const single = page.waitForEvent('dialog');
  page.once('dialog', (dialog) => dialog.accept());
  await page
    .getByRole('button', { name: 'Delete submission', exact: true })
    .click();
  expect((await single).message()).toMatch(/this submission.*cannot be undone/);
  await expect(page.getByText('No submissions to show')).toBeVisible();
});
