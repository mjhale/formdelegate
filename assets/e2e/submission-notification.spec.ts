import { expect, test } from '@playwright/test';
import { signIn } from './member';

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
