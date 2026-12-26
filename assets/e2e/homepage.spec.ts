import { expect, test } from '@playwright/test';

test('the inbox searches field names and values and resets on return', async ({
  page,
}) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: 'searchable inbox' });
  await link.click();
  await expect(page).toHaveURL(/#inbox$/);
  const query = page.getByRole('searchbox', { name: 'Search sample inbox' });
  const rows = page
    .getByRole('list', { name: 'Sample requests' })
    .getByRole('button');
  await expect(rows).toHaveCount(6);
  await query.fill('finish');
  await expect(rows).toHaveCount(3);
  await query.fill('GINGHAM');
  await expect(rows).toHaveCount(2);
  await expect(
    page.getByRole('article', { name: 'bea@example.test' })
  ).toContainText('Tangerine');
  await query.fill('nonexistent');
  await expect(page.getByText('No matching requests.')).toBeVisible();
  await page.getByRole('button', { name: 'Show all requests' }).click();
  await expect(rows).toHaveCount(6);
  await query.fill('belt');
  await expect(rows).toHaveCount(2);
  await link.click();
  await expect(query).toHaveValue('');
  await expect(rows).toHaveCount(6);
});

test('a sample reply stays on the page and returns focus to its opener', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Lena Ortiz/ }).click();
  const preview = page.getByRole('button', { name: 'Preview reply' });
  await preview.click();
  const dialog = page.getByRole('dialog', { name: 'Reply in your mail app' });
  await expect(dialog).toContainText(
    "Which model do you use? We'll get this fixed for you right away."
  );
  await expect(dialog).toContainText('lena@example.com');
  await expect(dialog.getByRole('link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(preview).toBeFocused();
  await page.getByRole('button', { name: 'Previous submission' }).click();
  await expect(
    page.getByRole('article', { name: 'bea@example.test' })
  ).toBeVisible();
});

test.describe('inbox rotation', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });
  test('the default reply can be closed after rotating to portrait', async ({
    page,
  }) => {
    await page.goto('/');
    const reply = page.getByRole('button', { name: 'Preview reply' });
    await reply.tap();
    const close = page.getByRole('button', { name: 'Close reply preview' });
    await expect(close).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(close).toBeInViewport();
    await close.tap();
    await expect(reply).toBeFocused();
    await page.getByRole('button', { name: 'Back to inbox' }).tap();
    await expect(page.getByRole('searchbox')).toBeVisible();
  });

  test('selecting a low row reveals its sender and editing search keeps the list open', async ({
    page,
  }) => {
    await page.goto('/');
    const last = page.getByRole('button', { name: /Olive Reed/ });
    await last.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await last.tap();
    await expect(
      page.getByRole('heading', { name: 'Olive Reed' })
    ).toBeInViewport({ ratio: 1 });
    const search = page.getByRole('searchbox');
    await search.fill('beltt');
    await page.setViewportSize({ width: 390, height: 844 });
    await search.press('Backspace');
    await expect(search).toBeFocused();
    await expect(
      page.getByRole('button', { name: /Olive Reed/ })
    ).toBeVisible();
  });
});

for (const action of ['Preview reply']) {
  test(
    'Back and Forward dismiss ' + action + ' without locking either page',
    async ({ page }) => {
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await page.goto('/pricing');
      await page
        .getByRole('banner')
        .getByRole('link', { name: 'Form Delegate' })
        .click();
      const opener = page.getByRole('button', { name: action });
      await opener.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.goBack();
      await expect(
        page.getByRole('heading', { name: 'Start free.' })
      ).toBeVisible();
      // A script can scroll through an overflow lock. A visitor cannot.
      await page.mouse.wheel(0, 400);
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);
      await page.goForward();
      await expect(
        page.getByRole('heading', { name: 'HTML forms, no backend.' })
      ).toBeVisible();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await opener.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(errors).toEqual([]);
    }
  );
}

test('requests land in order once, then replay on hover or keyboard', async ({
  page,
}) => {
  await page.goto('/');
  const tray = page.locator('.inbox-art');
  const replay = page.getByRole('button', {
    name: 'Replay the inbox animation',
  });
  await expect(tray).toHaveAttribute('data-arrival', 'ready');
  await expect(replay).toBeHidden();
  await tray.evaluate((svg) => {
    svg.addEventListener('animationstart', ({ target }) => {
      const slip = target as SVGElement;
      svg.setAttribute(
        'data-history',
        (svg.getAttribute('data-history') ?? '') +
          (slip.classList.contains('relay-slip') ? 'L' : 'B')
      );
    });
  });
  await tray.scrollIntoViewIfNeeded();
  await expect(tray).toHaveAttribute('data-arrival', 'idle');
  await expect(tray).toHaveAttribute('data-history', 'LB');
  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect(tray).not.toBeInViewport();
  await tray.scrollIntoViewIfNeeded();
  await expect(tray).toBeInViewport();
  await expect(tray).toHaveAttribute('data-arrival', 'idle');
  await replay.hover();
  await expect(tray).toHaveAttribute('data-arrival', 'playing');
  await expect(tray).toHaveAttribute('data-arrival', 'idle');
  await replay.press('Enter');
  await expect(tray).toHaveAttribute('data-history', 'LBLBLB');
});

test('a tap replays both requests and reduced motion keeps them still', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 375, height: 700 },
  });
  try {
    await page.goto('/');
    const tray = page.locator('.inbox-art');
    const replay = page.getByRole('button', {
      name: 'Replay the inbox animation',
    });
    await tray.scrollIntoViewIfNeeded();
    await expect(tray).toHaveAttribute('data-arrival', 'idle');
    await replay.tap();
    await expect(tray).toHaveAttribute('data-arrival', 'playing');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(replay).toHaveCount(0);
    for (const name of ['relay', 'stems']) {
      const slip = tray.locator('.' + name + '-slip');
      await expect(slip).toHaveCSS('opacity', '1');
      await expect(slip).toHaveCSS('animation-name', 'none');
    }
  } finally {
    await page.close();
  }
});
