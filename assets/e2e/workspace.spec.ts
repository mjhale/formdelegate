import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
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

async function deleteForm(page: Page) {
  await page.goto('/forms/10101010-1010-4010-8010-101010101010/edit');
  const section = page.getByRole('region', { name: 'Delete form' });
  await expect(section.getByText(/restore it .* for 7 days/)).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await section.getByRole('button', { name: 'Delete this form' }).click();
  await expect(
    page.getByRole('status', { name: 'Form deleted' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Recently deleted' })
  ).toBeVisible();
}

test('the deleted list cannot be opened as a form editor', async ({ page }) => {
  await page.goto('/forms/deleted/edit');
  await expect(
    page.getByRole('heading', { name: 'Page not found' })
  ).toBeVisible();
});

test('saving after another tab deletes the form keeps the draft and explains the conflict', async ({
  page,
  context,
}) => {
  await page.goto('/forms/10101010-1010-4010-8010-101010101010/edit');
  const name = page.getByLabel('Form name');
  const save = page.getByRole('button', { name: 'Save changes' });
  await name.fill('Draft');
  await expect(save).toBeEnabled();
  await deleteForm(await context.newPage());
  await save.click();
  await expect(
    page.locator('#form-editor section[role="alert"]')
  ).toContainText('This form has changed.');
  await expect(name).toHaveValue('Draft');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Page not found' })
  ).toBeVisible();
});

test('destructive controls wait for confirmation handlers before enabling', async ({
  page,
}) => {
  await deleteForm(page);
  // Let inline scripts reveal streamed HTML but prevent React hydration.
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'script'
      ? route.abort()
      : route.continue()
  );
  await page.goto('/forms');
  await expect(page.locator('button[value="purge"]')).toBeDisabled();
  await expect(page.locator('button[value="restore"]')).toBeEnabled();
  await page.goto('/forms/50505050-5050-4050-8050-505050505050/edit');
  await expect(page.locator('#delete-form-heading button')).toBeDisabled();
});

test('Undo restores the last active form and its inbox after the redirect', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    {
      name: 'current_team_id',
      value: '30303030-3030-4030-8030-303030303030',
      url: baseURL!,
    },
  ]);
  const nav = page.getByRole('navigation', { name: 'Sections' });
  const settings = page.getByRole('link', {
    name: 'Settings for Notifications contact form',
  });
  await deleteForm(page);
  const firstDeletion = page.url();
  await expect(page.getByText(/No active forms/)).toBeVisible();
  await expect(settings).toHaveCount(0);
  await expect(
    nav.getByRole('link', { name: 'Inbox', exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Recently deleted' })
      .getByText(/Restore before/)
  ).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page).toHaveURL(/\/forms$/);
  await expect(settings).toBeVisible();
  const restoredForm = page.getByRole('listitem').filter({ has: settings });
  await expect(restoredForm.getByText('1', { exact: true })).toBeVisible();
  await expect(
    restoredForm.getByText('submission', { exact: true })
  ).toBeVisible();
  await expect(nav.getByRole('link', { name: /^Inbox\s*1$/ })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Recently deleted' })
  ).toHaveCount(0);

  // Reopening an old redirect must never offer Undo for the newer deletion.
  await deleteForm(page);
  await page.goto(firstDeletion);
  await expect(
    page.getByRole('button', { name: 'Restore Notifications contact form' })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);

  // With no active forms, the header still contains the Create form link.
  await page.setViewportSize({ width: 320, height: 750 });
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = '150%';
    await document.fonts.ready;
  });
  const header = page.locator('main header').filter({
    has: page.getByRole('heading', { name: 'Forms', exact: true }),
  });
  await expect(header.getByRole('link', { name: 'Create form' })).toBeVisible();
  expect(await header.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true
  );
});

test('a team admin can cancel or confirm permanent deletion', async ({
  page,
}) => {
  await deleteForm(page);
  const purge = page.getByRole('button', { name: /Delete now.*Workshop/ });
  page.once('dialog', (dialog) => dialog.dismiss());
  await purge.click();
  await expect(purge).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await purge.click();
  await expect(page).toHaveURL(/\/forms$/);
  await expect(purge).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Settings for Workshop' })
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Settings for Contact' })
  ).toBeVisible();
});

test('a regular member can restore but cannot choose Delete now', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, `e2e-token-member-regular-${randomUUID()}`);
  await deleteForm(page);
  await expect(page.getByRole('button', { name: /Delete now/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore Workshop' }).click();
  await expect(
    page.getByRole('link', { name: 'Settings for Workshop' })
  ).toBeVisible();
});

test('Undo explains a restore blocked by the form limit', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!, `e2e-token-member-full-${randomUUID()}`);
  await deleteForm(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByRole('status', { name: 'Form deleted' }).getByRole('alert')
  ).toContainText('form limit');
  await expect(
    page.getByRole('button', { name: 'Restore Workshop' })
  ).toBeVisible();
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
