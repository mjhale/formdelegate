import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { signIn } from './member';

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
