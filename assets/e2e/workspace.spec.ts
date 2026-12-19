import { expect, test } from '@playwright/test';
import { signIn } from './member';

test.beforeEach(async ({ context, baseURL }) => {
  await signIn(context, baseURL!);
});

test('rename keeps the submitted name until success or cancellation', async ({
  page,
}) => {
  await page.goto('/account/team');
  const rename = page.getByRole('button', { name: 'Rename' });
  await rename.click();
  const input = page.getByLabel('Workspace name');
  await input.fill('Taken');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  await expect(page.getByText('Name already taken.')).toBeVisible();
  await expect(input).toHaveValue('Taken');
  await page.getByRole('button', { name: 'Cancel' }).first().click();
  await expect(page.getByText('Name already taken.')).toHaveCount(0);
  await expect(page.getByText('Check the highlighted fields.')).toHaveCount(0);
  await rename.click();
  await input.fill('New workspace');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(rename).toBeVisible();
  await expect(page.getByRole('main').getByText('New workspace')).toBeVisible();
});

test('unverified owners see the warning and backend errors scroll into view', async ({
  page,
}) => {
  await page.goto('/forms/new');
  await expect(
    page.getByText('Please verify your email address')
  ).toBeVisible();
  await page.getByLabel('Form name').fill('Workshop');
  await page.getByRole('link', { name: 'Webhooks', exact: true }).click();
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByText('hosts: Invalid domain.')).toBeInViewport();
  await expect(page.getByText('name: Already in use.').last()).toHaveCSS(
    'color',
    'rgb(179, 38, 30)'
  );
});

test('switching forms offers a chance to keep unsaved edits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/forms/10101010-1010-4010-8010-101010101010/edit');
  const field = page.getByLabel('Form name');
  await field.fill('Draft');
  const picker = page.getByLabel('Choose form to edit');
  expect((await picker.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  page.once('dialog', (dialog) => dialog.dismiss());
  await picker.selectOption({ label: 'Contact' });
  await expect(field).toHaveValue('Draft');
  await expect(picker).toHaveValue('10101010-1010-4010-8010-101010101010');
});

test('mobile team tables retain their headers and fit long addresses', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.goto('/account/team');
  const tables = page.getByRole('table');
  await expect(tables).toHaveCount(2);
  await expect(
    tables.first().getByRole('columnheader', { name: 'Member' })
  ).toHaveCount(1);
  await expect(
    tables.last().getByText('Invited by', { exact: true }).last()
  ).toBeVisible();
  await expect(
    tables.last().getByText('Expires', { exact: true }).last()
  ).toBeVisible();
  for (const table of await tables.all()) {
    expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true
    );
  }
});
