import { expect, test } from '@playwright/test';
import { signIn } from './member';

test('a failure alert asks to switch teams before showing that form’s filtered inbox', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  const teamId = '30303030-3030-4030-8030-303030303030';
  const formId = '10101010-1010-4010-8010-101010101010';
  await page.goto(
    `/submissions?delivery=failed&form%5B%5D=${formId}&teamId=${teamId}`
  );
  await expect(
    page.getByText('Switch to Notifications team to view this alert.')
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Submission inbox' })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(
    page.getByRole('button', { name: 'Failed deliveries' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: /Message for the notifications team/ })
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get('form[]')).toBe(formId);
  expect(
    (await context.cookies()).find(({ name }) => name === 'current_team_id')
      ?.value
  ).toBe(teamId);
});

test('failure alerts for another team do not open the current workspace’s results', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto(
    '/submissions?delivery=failed&teamId=90909090-9090-4090-8090-909090909090'
  );
  await expect(
    page.getByRole('heading', { name: 'Page not found' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Switch workspace' })
  ).toHaveCount(0);
});

test('permalink retries use the named team and refresh only the failed destination', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto(
    '/submissions/30303030-3030-4030-8030-303030303030/40404040-4040-4040-8040-404040404040'
  );
  const log = page.getByRole('region', { name: 'Delivery', exact: true });
  const hook = log
    .getByRole('listitem')
    .filter({ hasText: 'hooks.example.test' });
  await expect(hook.getByText('Failed', { exact: true })).toBeVisible();
  await hook.getByRole('button', { name: /Retry delivery/ }).click();
  await expect(log.getByRole('status')).toHaveText(
    'Retry queued using current integration settings.'
  );
  await expect(hook.getByText('Retrying', { exact: true })).toBeVisible();
  await expect(log.getByRole('button')).toHaveCount(0);
  await page.reload();
  await expect(hook.getByText('Retrying', { exact: true })).toBeVisible();
  await expect(
    hook.getByText('20 lifetime attempts · Up to 20 per run')
  ).toBeVisible();
  await expect(log.getByText('Delivered', { exact: true })).toHaveCount(1);
  expect(
    (await context.cookies()).find(({ name }) => name === 'current_team_id')
      ?.value
  ).toBe('team-e2e');
});

test('a notification opens its submission while another team is selected', async ({
  page,
  context,
  baseURL,
}) => {
  const token = await signIn(context, baseURL!);
  const teamId = '30303030-3030-4030-8030-303030303030';
  const submissionId = '40404040-4040-4040-8040-404040404040';
  await page.goto(`/submissions/${teamId}/${submissionId}`);
  await expect(
    page.getByRole('heading', { name: 'Notifications contact form' })
  ).toBeVisible();
  await expect(
    page
      .getByRole('paragraph')
      .filter({ hasText: 'Message for the notifications team' })
  ).toBeVisible();
  async function readState() {
    const response = await context.request.get(
      `http://127.0.0.1:3101/v1/teams/${teamId}/submissions/${submissionId}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return (await response.json()).data.read;
  }
  await expect.poll(readState).toBe(true);
  await page.getByRole('button', { name: 'Mark unread' }).click();
  await expect.poll(readState).toBe(false);
  await expect(page.getByRole('button', { name: 'Mark unread' })).toHaveCount(
    0
  );
  expect(
    (await context.cookies()).find(({ name }) => name === 'current_team_id')
      ?.value
  ).toBe('team-e2e');
});

test('permalink navigation follows moderation changes', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto(
    '/submissions/30303030-3030-4030-8030-303030303030/40404040-4040-4040-8040-404040404040'
  );
  const nav = page.getByRole('navigation', { name: 'Sections' });
  const main = page.getByRole('main');
  await page.getByRole('button', { name: 'Mark as spam' }).click();
  await expect(nav.getByRole('link', { name: /^Spam/ })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(
    main.getByRole('link', { name: 'Spam', exact: true })
  ).toHaveAttribute('href', '/submissions?view=spam');
  await expect(page.getByRole('button', { name: 'Mark unread' })).toHaveCount(
    0
  );
  await page.getByRole('button', { name: 'Not spam' }).click();
  await expect(nav.getByRole('link', { name: /^Inbox/ })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(page.getByRole('button', { name: 'Mark unread' })).toBeVisible();
});
