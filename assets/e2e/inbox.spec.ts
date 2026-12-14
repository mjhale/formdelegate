import { expect, test } from '@playwright/test';

test('mobile inbox, reader and forms use the space for the active page', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: 'access_token', value: 'e2e-token-member', url: baseURL! },
    { name: 'user_id', value: '202', url: baseURL! },
    { name: 'current_team_id', value: 'team-e2e', url: baseURL! },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/submissions');
  const main = page.getByRole('main');
  const row = page.getByRole('button', { name: /Mina Castillo/ });
  await expect(row).toBeVisible();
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
  await page.getByRole('button', { name: 'Inbox', exact: true }).click();
  await row.click();
  await expect(
    page.getByRole('heading', { name: 'Mina Castillo' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to inbox' }).click();
  await expect(row).toBeFocused();
  await page.getByRole('link', { name: 'Forms', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Edit Workshop' })).toBeVisible();
  await expect(main).not.toHaveCSS('padding-left', '0px');
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await page.getByRole('link', { name: 'Inbox', exact: true }).click();
  await expect(row).toBeVisible();
  await expect(main).toHaveCSS('padding-left', '0px');
  await expect(page.getByRole('contentinfo')).toBeHidden();
});
