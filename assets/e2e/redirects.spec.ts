import { expect, test } from '@playwright/test';
import { signIn } from './member';

const notification =
  '/submissions/30303030-3030-4030-8030-303030303030/40404040-4040-4040-8040-404040404040?from=mail';
const crossSite = { 'Sec-Fetch-Site': 'cross-site' };

test('expired notification link reaches sign-in with the original destination', async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, baseURL!, 'expired');
  // localhost is cross-site with the app on 127.0.0.1, like a webmail link.
  await page.goto('http://localhost:3101/submission-fixture');
  await page.setContent(
    `<a href="${baseURL}${notification}">Open submission</a>`
  );
  await page.getByRole('link', { name: 'Open submission' }).click();
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('destination')).toBe(
    notification
  );
  expect(
    (await context.cookies()).filter((c) =>
      ['user_id', 'access_token', 'current_team_id'].includes(c.name)
    )
  ).toHaveLength(0);
});

test('cross-site expiry clears rejected tokens and preserves valid sessions', async ({
  context,
  baseURL,
}) => {
  const token = await signIn(context, baseURL!);
  const expire = () =>
    context.request.get('/session-expired?destination=%2F%2Fevil.test', {
      headers: crossSite,
      maxRedirects: 0,
    });
  const valid = await expire();
  expect(valid.status()).toBe(307);
  expect(
    (await context.cookies()).find((c) => c.name === 'access_token')?.value
  ).toBe(token);
  await signIn(context, baseURL!, 'expired');
  const expired = await expire();
  expect(new URL(expired.headers().location).pathname).toBe('/login');
  expect(new URL(expired.headers().location).search).toBe('');
  expect(await context.cookies()).toHaveLength(0);
});

test('legacy dashboard and form URLs preserve query parameters', async ({
  request,
}) => {
  const form = '/forms/10101010-1010-4010-8010-101010101010';
  for (const [path, target] of [
    ['/dashboard', '/submissions'],
    [form, `${form}/edit`],
  ]) {
    const response = await request.get(`${path}?from=bookmark`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toContain(`${target}?from=bookmark`);
  }
});

test('team action lets the expired-session redirect reach the browser', async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/account/team');
  await page.getByRole('button', { name: 'Rename' }).click();
  await page.getByLabel('Workspace name').fill('New workspace');
  await signIn(context, baseURL!, 'expired');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('destination')).toBe(
    '/account/team'
  );
});
