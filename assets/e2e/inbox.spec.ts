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
