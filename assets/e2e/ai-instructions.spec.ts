import { expect, test } from '@playwright/test';
import { signIn } from './member';

const contactId = '50505050-5050-4050-8050-505050505050';
const workshopId = '10101010-1010-4010-8010-101010101010';
const origin =
  process.env.NEXT_PUBLIC_FORM_ORIGIN || 'https://www.formdelegate.com';

test.beforeEach(async ({ context, baseURL }) => {
  await signIn(context, baseURL!);
});

test('copy AI instructions uses the selected form on cards and in settings', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/forms');
  const read = () => page.evaluate(() => navigator.clipboard.readText());
  const copy = (name: string) =>
    page.getByRole('button', {
      name: 'Copy AI instructions for ' + name,
    });
  await copy('Contact').click();
  await expect(copy('Contact')).toHaveText('Instructions copied');
  await expect.poll(read).toContain(new URL('/f/' + contactId, origin).href);
  expect(await read()).toContain('"Contact"');
  await copy('Workshop').click();
  await expect.poll(read).toContain(new URL('/f/' + workshopId, origin).href);
  const instructions = await read();
  expect(instructions).toContain('"Workshop"');
  expect(instructions).not.toContain(contactId);
  await page.getByRole('link', { name: 'Settings for Workshop' }).click();
  await expect(
    page.getByRole('heading', { name: 'Workshop', level: 1 })
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Copy endpoint for Workshop' })
    .click();
  await expect.poll(read).toBe(new URL('/f/' + workshopId, origin).href);
  await copy('Workshop').click();
  await expect.poll(read).toBe(instructions);
  await expect(page).toHaveURL(new RegExp('/forms/' + workshopId + '/edit$'));
});

test('a blocked clipboard exposes the instructions for manual copy on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  );
  await page.goto('/forms');
  await page
    .getByRole('button', { name: 'Copy AI instructions for Contact' })
    .click();
  const fallback = page.getByRole('textbox', {
    name: 'Select and copy these instructions manually.',
  });
  await expect(fallback).toHaveAttribute('readonly', '');
  expect(await fallback.inputValue()).toContain(
    new URL('/f/' + contactId, origin).href
  );
  await fallback.focus();
  expect(
    await fallback.evaluate(
      (el: HTMLTextAreaElement) =>
        el.selectionEnd - el.selectionStart === el.value.length
    )
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  );
  await page.getByRole('link', { name: 'Settings for Contact' }).click();
  await expect(
    page.getByRole('heading', { name: 'Contact', level: 1 })
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Copy AI instructions for Contact' })
    .click();
  await expect(fallback).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  );
});
