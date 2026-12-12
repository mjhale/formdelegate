import { expect, test } from '@playwright/test';

test('a notification opens its submission while another team is selected', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: 'access_token', value: 'e2e-token-member', url: baseURL! },
    { name: 'user_id', value: '202', url: baseURL! },
    { name: 'current_team_id', value: 'team-e2e', url: baseURL! },
  ]);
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
  expect(
    (await context.cookies()).find(({ name }) => name === 'current_team_id')
      ?.value
  ).toBe('team-e2e');
});
