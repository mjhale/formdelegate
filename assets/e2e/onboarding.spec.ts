import { expect, test, type Page } from '@playwright/test';
import { mockChallenge } from './challenge';
import { signIn } from './member';

const contact = '50505050-5050-4050-8050-505050505050';
const warning = 'Please verify your email address';

test.beforeEach(async ({ context }) => {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'js.hcaptcha.com') return mockChallenge(route);
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
});

async function fill(page: Page, email: string) {
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Full name').fill('Lea Brooks');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByLabel('Confirm password').fill('test-password');
}

for (const [width, height] of [
  [320, 568],
  [390, 650],
  [390, 844],
  [1440, 900],
]) {
  test(`duplicate email is visible and correctable at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/signup');
    await page.getByText('Complete test challenge').click();
    await fill(page, 'existing@example.test');
    const submit = page.getByRole('button', { name: 'Create account' });
    await submit.evaluate((button) =>
      button.scrollIntoView({ block: 'center' })
    );
    await submit.click();
    const email = page.getByLabel('Email', { exact: true });
    const error = page.getByText(/This email is already registered/);
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(error).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole('link', { name: 'Sign in instead' })
    ).toHaveAttribute('href', '/login');
    await email.fill('corrected@example.test');
    await expect(error).toHaveCount(0);
    await expect(email).toHaveAttribute('aria-invalid', 'false');
    await expect(page.getByLabel('Full name')).toHaveValue('Lea Brooks');
    await expect(page.getByLabel('Confirm password')).toHaveValue(
      'test-password'
    );
    await submit.click();
    await expect(
      page.getByText('Complete the verification challenge.')
    ).toBeInViewport();
    await page.getByText('Complete test challenge').click();
    await expect(
      page.getByText('Complete the verification challenge.')
    ).toHaveCount(0);
    await submit.click();
    await expect(page).toHaveURL(/\/submissions$/);
  });
}

test('blocked challenge can be retried without losing typed fields', async ({
  page,
}) => {
  const script = 'https://js.hcaptcha.com/**';
  await page.route(script, (r) => r.abort());
  await page.goto('/signup');
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
  await fill(page, 'new@example.test');
  const retry = page.getByRole('button', { name: 'Retry verification' });
  await expect(retry).toBeVisible({ timeout: 10000 });
  await expect(
    page.getByRole('button', { name: 'Create account' })
  ).toBeDisabled();
  await page.unroute(script);
  await retry.click();
  await page.getByText('Complete test challenge').click();
  await expect(page.getByLabel('Full name')).toHaveValue('Lea Brooks');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/submissions$/);
});

test('successful registration with an interrupted sign-in offers only sign-in', async ({
  page,
}) => {
  await page.goto('/signup?destination=%2Fforms%2Fnew');
  await page.getByText('Complete test challenge').click();
  await fill(page, 'interrupted@example.test');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/Your account was created/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Create account' })
  ).toHaveCount(0);
  await expect(page.getByText(/Already have an account/)).toHaveCount(0);
  const resume = page.getByRole('link', { name: 'Sign in to continue' });
  await expect(resume).toBeFocused();
  await resume.click();
  await expect(page).toHaveURL(/login\?destination=%2Fforms%2Fnew$/);
});

test('confirmation returns a signed-out visitor through login', async ({
  page,
}) => {
  await page.goto('/user-confirmation?token=welcome');
  await page.getByRole('link', { name: 'Continue to inbox' }).click();
  await expect(page).toHaveURL(/login\?destination=%2Fsubmissions$/);
});

test('confirmation in another tab updates the original draft', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/forms');
  await page.getByRole('link', { name: 'Create form', exact: true }).click();
  const banner = page.getByText(warning).filter({ visible: true });
  const field = page.getByLabel('Form name');
  await expect(field).toBeVisible();
  await expect(banner).toBeVisible();
  await field.fill('Garden consultations');
  const mail = await context.newPage();
  await mail.goto('/user-confirmation?token=welcome');
  await mail.getByRole('link', { name: 'Continue to inbox' }).click();
  await expect(mail).toHaveURL(/\/submissions$/);
  await expect(mail.getByText(warning)).toHaveCount(0);
  await page.bringToFront();
  // The headless shell keeps background pages focused. Send the return event.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(banner).toHaveCount(0);
  await expect(field).toHaveValue('Garden consultations');
});

test('the first filtered inbox checks for a delivery and keeps its form', async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const token = await signIn(context, baseURL!);
  await page.goto('/user-confirmation?token=welcome');
  await page.getByRole('link', { name: 'Continue to inbox' }).click();
  await expect(page).toHaveURL(/\/submissions$/);
  await page.goto('/forms');
  await page.getByText('Connect your website').click();
  const origin =
    process.env.NEXT_PUBLIC_FORM_ORIGIN || 'https://www.formdelegate.com';
  const endpoint = new URL('/f/' + contact, origin).href;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy HTML for Contact' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(`<form action="${endpoint}" method="POST">`);
  await page.getByRole('button', { name: 'Copy endpoint for Contact' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(endpoint);
  await page.getByRole('link', { name: 'Open inbox for Contact' }).click();
  await expect(
    page.getByText('Waiting for your first submission')
  ).toBeVisible();
  await page.getByRole('button', { name: 'Check for submissions' }).click();
  await expect(page.getByText('No new submissions yet.')).toBeVisible();
  const result = await request.post('http://127.0.0.1:3101/deliver-contact', {
    headers: { Authorization: 'Bearer ' + token },
  });
  expect(result.ok()).toBeTruthy();
  await page.getByRole('button', { name: 'Check for submissions' }).click();
  await expect(page.getByRole('button', { name: /Nora Ellis/ })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('form[]')).toBe(contact);
  await expect(page.getByText('Mina Castillo')).toHaveCount(0);
});

test('a real search still offers filter recovery', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/submissions?form[]=' + contact + '&query=missing');
  await expect(page.getByText('No matching submissions')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Clear search and filters' })
  ).toBeVisible();
});

test('returning from a welcome link also clears the warning on the next form', async ({
  page,
  context,
  baseURL,
}) => {
  const token = await signIn(context, baseURL!);
  await page.goto('/submissions');
  await expect(page.getByText(warning)).toBeVisible();
  // A confirmation from another device won't dispatch a storage event.
  const result = await context.request.get(
    'http://127.0.0.1:3101/v1/users/confirm?token=welcome',
    { headers: { Authorization: 'Bearer ' + token } }
  );
  expect(result.ok()).toBeTruthy();
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange'))
  );
  await expect(page.getByText(warning)).toHaveCount(0);
  await page.getByRole('link', { name: 'Forms', exact: true }).click();
  await page.getByRole('link', { name: 'Create form', exact: true }).click();
  await expect(page.getByLabel('Form name')).toBeVisible();
  await expect(page.getByText(warning)).toHaveCount(0);
});

test('an empty inbox picks up a website test on return without a reload', async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const token = await signIn(context, baseURL!);
  const headers = { Authorization: 'Bearer ' + token };
  await request.get('http://127.0.0.1:3101/v1/users/confirm?token=welcome', {
    headers,
  });
  await page.goto('/submissions?form[]=' + contact);
  // Wait for the interactive inbox before simulating a return from the site.
  await page.getByRole('button', { name: 'Check for submissions' }).click();
  await expect(page.getByText('No new submissions yet.')).toBeVisible();
  const result = await request.post('http://127.0.0.1:3101/deliver-contact', {
    headers,
  });
  expect(result.ok()).toBeTruthy();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('button', { name: /Nora Ellis/ })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('form[]')).toBe(contact);
});

test('a new account can confirm, create its first form and check the unfiltered inbox', async ({
  page,
  context,
  request,
}) => {
  await page.goto('/signup');
  await page.getByText('Complete test challenge').click();
  await fill(page, 'studio@example.test');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(warning)).toBeVisible();
  await page.goto('/user-confirmation?token=welcome');
  await page.getByRole('link', { name: 'Continue to inbox' }).click();
  await expect(page.getByText('Create your first form')).toBeVisible();
  await expect(page.getByText(warning)).toHaveCount(0);
  await page.getByRole('link', { name: 'Create form', exact: true }).click();
  await page.getByLabel('Form name').fill('Contact');
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByText('Connect your website')).toBeVisible();
  await page.goto('/submissions');
  const check = page.getByRole('button', { name: 'Check for submissions' });
  await expect(check).toBeVisible();
  const session = (await context.cookies()).find(
    (c) => c.name === 'access_token'
  );
  const result = await request.post('http://127.0.0.1:3101/deliver-contact', {
    headers: { Authorization: 'Bearer ' + session?.value },
  });
  expect(result.ok()).toBeTruthy();
  await check.click();
  await expect(page.getByRole('button', { name: /Nora Ellis/ })).toBeVisible();
  await expect(check).toHaveCount(0);
});

test('correcting one error keeps other errors and the completed challenge', async ({
  page,
}) => {
  await page.goto('/signup');
  await page.getByText('Complete test challenge').click();
  await fill(page, 'bad-address');
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('different-password');
  const submit = page.getByRole('button', { name: 'Create account' });
  await submit.click();
  const email = page.getByLabel('Email', { exact: true });
  await expect(email).toBeFocused();
  await email.fill('correct@example.test');
  await expect(email).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByText("Passwords don't match")).toBeVisible();
  await password.fill('test-password');
  await expect(page.getByText("Passwords don't match")).toHaveCount(0);
  await submit.click();
  await expect(page).toHaveURL(/\/submissions$/);
});

test('an invited member with an existing address keeps the invitation on sign-in', async ({
  page,
}) => {
  const destination = '/team-invitations/accept?token=invite-token';
  const query = new URLSearchParams({ destination });
  await page.goto('/signup?' + query);
  await page.getByText('Complete test challenge').click();
  await fill(page, 'existing@example.test');
  await page.getByRole('button', { name: 'Create account to accept' }).click();
  await expect(
    page.getByText(/This email is already registered/)
  ).toBeVisible();
  const login = page.getByRole('link', { name: 'Sign in instead' });
  await expect(login).toHaveCount(1);
  await expect(login).toHaveAttribute('href', '/login?' + query);
});

test('an expired confirmation link still offers a replacement', async ({
  page,
}) => {
  await page.goto('/user-confirmation?token=expired');
  await expect(
    page.getByRole('link', { name: 'new confirmation link' })
  ).toHaveAttribute('href', '/user-confirmation/request');
  await expect(
    page.getByRole('link', { name: 'Continue to inbox' })
  ).toHaveCount(0);
});

test('an unverified owner sees verification before the first test', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto('/forms');
  await page.getByText('Connect your website').click();
  const verify = page
    .getByText('Verify your email before sending a test from your website.')
    .filter({ visible: true });
  await expect(verify).toBeVisible();
  await page.getByRole('link', { name: 'Open inbox for Contact' }).click();
  await expect(
    page.getByText('Waiting for your first submission')
  ).toBeVisible();
  await expect(verify).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Check for submissions' })
  ).toHaveCount(0);
});

test('Needs review and Spam keep their filtered empty states', async ({
  page,
  context,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  for (const view of ['review', 'spam']) {
    await page.goto('/submissions?form[]=' + contact + '&view=' + view);
    await expect(page.getByText('No matching submissions')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Clear search and filters' })
    ).toHaveAttribute('href', '/submissions?view=' + view);
    await expect(
      page.getByText('Waiting for your first submission')
    ).toHaveCount(0);
  }
});
