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

for (const action of [
  'Preview reply',
  'Watch demo',
  'See the HTML',
  'Watch 24 Stems',
]) {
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

test('Make It Send loads only on demand, plays captions and returns focus', async ({
  page,
}) => {
  const movies: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.mp4')) movies.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  const watch = page.getByRole('button', { name: /Watch demo/ });
  await expect(watch).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  expect(movies).toEqual([]);
  await watch.click();
  const film = page.getByRole('dialog', { name: 'Make It Send' });
  await expect(film.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(film.locator('#fx-caption')).toHaveText(
    'Relay fixes turntables.'
  );
  expect([...new Set(movies)]).toEqual(['/demo/workshop.mp4']);
  await film.getByRole('button', { name: 'Pause' }).click();
  await expect(film.locator('video')).toHaveJSProperty('paused', true);
  await page.keyboard.press('m');
  await expect(film.locator('video')).toHaveJSProperty('muted', true);
  await page.keyboard.press('c');
  await expect(film.locator('#fx-caption')).toBeHidden();
  await film.getByRole('button', { name: /Show transcript/ }).click();
  const transcript = film.getByRole('region', {
    name: 'Transcript and direction',
  });
  await expect(transcript).toContainText('Relay fixes turntables.');
  await expect(transcript).toContainText(
    "We'll get this fixed for you right away."
  );
  await transcript.getByText('Read the AI instructions').click();
  await expect(transcript.getByText(/Use POST to/)).toBeVisible();
  await expect(film.locator('video')).toHaveJSProperty('currentTime', 24.8);
  await transcript.getByRole('button', { name: /The form card shows/ }).click();
  await expect(film.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('video')).toHaveCount(0);
  await expect(watch).toBeFocused();
});

for (const transcript of [false, true]) {
  test(
    'fullscreen keeps focus on the player ' +
      (transcript ? 'with' : 'without') +
      ' the transcript',
    async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: /Watch demo/ }).click();
      const film = page.getByRole('dialog');
      const expand = film.getByRole('button', {
        name: 'Full screen',
        exact: true,
      });
      if (transcript)
        await film.getByRole('button', { name: /Show transcript/ }).click();
      await expand.click();
      const exit = film.getByRole('button', { name: 'Exit full screen' });
      await expect(exit).toBeVisible();
      const play = film.getByRole('button', { name: /^(Play|Pause)$/ });
      await expect(play).toBeFocused();
      // Tab may reach the browser toolbar, but never an obscured control.
      const outside = film.locator(':focus:not(#fx-player *)');
      await exit.press('Tab');
      await expect(outside).toHaveCount(0);
      await play.press('Shift+Tab');
      await expect(outside).toHaveCount(0);
      await exit.click();
      await expect(expand).toBeFocused();
      if (transcript) await expect(film.getByRole('region')).toBeVisible();
    }
  );
}

test('seeking away from the end clears Replay and replaying keeps shortcuts active', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Watch demo/ }).click();
  const film = page.getByRole('dialog');
  const clip = film.locator('video');
  const replay = film.getByRole('button', { name: 'Replay film' });
  async function finish() {
    await expect(film.getByRole('button', { name: 'Pause' })).toBeVisible();
    await clip.evaluate((v: HTMLVideoElement) => {
      v.currentTime = v.duration;
    });
    await expect(replay).toBeVisible();
  }
  await finish();
  await page.keyboard.press('ArrowLeft');
  await expect(replay).toBeHidden();
  await page.keyboard.press('k');
  await finish();
  await replay.press('Enter');
  await expect(film.getByRole('button', { name: 'Pause' })).toBeFocused();
  await page.keyboard.press('k');
  await expect(clip).toHaveJSProperty('paused', true);
});

test('the transcript leaves the controls reachable in short landscape windows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 200 });
  await page.goto('/');
  await page.getByRole('button', { name: /Watch demo/ }).click();
  await page.getByRole('button', { name: /Show transcript/ }).click();
  await page
    .getByRole('button', { name: 'Full screen', exact: true })
    .click({ trial: true });
  await expect(
    page.getByRole('region', { name: 'Transcript and direction' })
  ).toBeInViewport({ ratio: 1 });
});

test('portrait phones get the square demo and a direct link to Lena', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/');
  await page.getByRole('searchbox').fill('gingham');
  await page.getByRole('button', { name: /Watch demo/ }).click();
  const film = page.getByRole('dialog', { name: 'Make It Send' });
  await expect(film.locator('video')).toHaveAttribute(
    'src',
    '/demo/compact.mp4'
  );
  await expect(film.getByRole('button', { name: 'Pause' })).toBeVisible();
  await film.getByRole('button', { name: /Show transcript/ }).click();
  await expect(film).toContainText('The turntable spins at the bottom');
  await film.getByRole('button', { name: 'Open Lena’s request' }).click();
  await expect(page.getByRole('heading', { name: 'Lena Ortiz' })).toBeFocused();
  await expect(page.getByRole('article', { name: 'Lena Ortiz' })).toContainText(
    'Belt drive'
  );
  await page.getByRole('button', { name: 'Back to inbox' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
});

test('the header and footer omit the two homepage section links', async ({
  page,
}) => {
  await page.goto('/');
  const footer = page.getByRole('navigation', { name: 'Footer' });
  await expect(footer.getByRole('link', { name: 'Pricing' })).toHaveAttribute(
    'href',
    '/pricing'
  );
  await expect(footer.getByRole('link', { name: 'FAQ' })).toHaveAttribute(
    'href',
    '/faq'
  );
  for (const section of [page.getByRole('banner'), footer]) {
    await expect(
      section.getByRole('link', {
        name: /^(How it works|Showcase)$/i,
        includeHidden: true,
      })
    ).toHaveCount(0);
  }
});

test('the HTML example opens the AI setup chapter and restores focus', async ({
  page,
}) => {
  await page.goto('/#how-it-works');
  await expect(
    page.getByRole('heading', { name: 'From form to inbox.' })
  ).toBeInViewport();
  const html = page.getByRole('button', { name: 'See the HTML' });
  await html.click();
  const code = page.getByRole('dialog', { name: 'Connect your HTML form' });
  await code.getByRole('button', { name: 'Close example' }).click();
  await expect(html).toBeFocused();
  await html.click();
  await expect(code.locator('pre')).toContainText(
    'action="https://www.formdelegate.com/f/YOUR_ID"'
  );
  await expect(code.locator('pre')).toContainText('method="POST"');
  await code.getByRole('button', { name: 'Watch the AI setup' }).click();
  const film = page.getByRole('dialog', { name: 'Make It Send' });
  await expect(code).toBeHidden();
  await film.getByRole('button', { name: 'Pause' }).click();
  const at = await film
    .locator('video')
    .evaluate((v: HTMLVideoElement) => v.currentTime);
  expect(at).toBeGreaterThanOrEqual(17.93);
  expect(at).toBeLessThan(22.67);
  await film.getByRole('button', { name: 'Close film' }).click();
  await expect(html).toBeFocused();
});

test('the steps wait for a page scroll even when fully visible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.goto('/');
  const steps = page.locator('#how-it-works .steps');
  const key = steps.locator('.send-key .keycap');
  await expect(steps).toBeInViewport({ ratio: 1 });
  await expect(key).toHaveCSS('animation-name', 'none');

  await page.evaluate(() => window.scrollBy(0, 120));
  await expect(key).toHaveCSS('animation-name', 'press-key');
});

test('the send key and replay button animate the press and bell', async ({
  page,
}) => {
  await page.goto('/');
  const steps = page.locator('#how-it-works');
  const replay = steps.getByRole('button', {
    name: 'Replay the submission animation',
  });
  const send = steps.getByRole('button', {
    name: 'Send a sample through the animation',
  });
  const sequence = () =>
    steps.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((a) => (a as CSSAnimation).animationName)
    );
  // Finish the scroll-triggered run before testing either button from idle.
  await steps.locator('.steps').scrollIntoViewIfNeeded();
  async function expectRun() {
    await expect
      .poll(sequence)
      .toEqual(expect.arrayContaining(['press-key', 'revolve', 'ring']));
    await steps.evaluate((el) =>
      el.getAnimations({ subtree: true }).forEach((a) => a.finish())
    );
    await expect.poll(sequence).toEqual([]);
  }
  await expectRun();
  for (const control of [send, replay]) {
    await control.click();
    await expectRun();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(replay).toBeHidden();
  await expect(send).toBeHidden();
  await expect(steps.locator('.still-key')).toBeVisible();
  await expect(
    steps.getByRole('button', { name: 'See the HTML' })
  ).toBeVisible();
});

test('returning home preserves scroll until the next inquiry click', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 844, height: 320 });
  await page.goto('/');
  const inquiry = page.getByRole('button', { name: 'See the inquiry' });
  const sender = page.getByRole('heading', { name: 'bea@example.test' });
  await inquiry.click();
  await expect(sender).toBeFocused();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('banner').getByRole('link', { name: 'Pricing' }).click();
  await expect(
    page.getByRole('heading', { name: 'Start free.' })
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'HTML forms, no backend.' })
  ).toBeVisible();
  // Wait for any focus requests queued while the cached page was restored.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
  await expect(sender).not.toBeFocused();
  await expect(page.getByRole('banner')).toBeInViewport();
  await inquiry.click();
  await expect(sender).toBeFocused();
  await expect(sender).toBeInViewport({ ratio: 1 });
});

test('both 24 Stems inquiry links open Bea’s complete order without prior filters', async ({
  page,
}) => {
  await page.goto('/');
  const search = page.getByRole('searchbox');
  const order = page.getByRole('article', { name: 'bea@example.test' });
  for (const viaFilm of [false, true]) {
    await search.fill('belt');
    await expect(order).toHaveCount(0);
    if (viaFilm) {
      await page.getByRole('button', { name: /Watch 24 Stems/ }).click();
      const film = page.getByRole('dialog', { name: '24 Stems' });
      await expect(film.locator('video')).toHaveAttribute(
        'src',
        '/demo/showcase.mp4'
      );
      await expect(film.getByRole('button', { name: 'Pause' })).toBeVisible();
      await film
        .getByRole('button', { name: 'Open the bouquet inquiry' })
        .click();
    } else await page.getByRole('button', { name: 'See the inquiry' }).click();
    await expect(order.getByRole('heading')).toBeFocused();
    await expect(search).toHaveValue('');
    await expect(order).toContainText('Tangerine');
    await expect(order).toContainText('Blue gingham bow');
    await expect(order.getByRole('definition')).toHaveText([
      'Poppies',
      'Tangerine',
      '24',
      'Blue gingham bow',
    ]);
    await expect(
      page.getByRole('list', { name: 'Sample requests' }).getByRole('button')
    ).toHaveCount(6);
  }
});
test('the phone customer case label sits between the headline and film', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/#showcase');
  await expect(
    page.getByRole('heading', { name: /Two dozen poppies/ })
  ).toBeInViewport();
  const title = await page
    .getByRole('heading', { name: /Two dozen poppies/ })
    .boundingBox();
  const label = await page.getByText(/Customer case/).boundingBox();
  const poster = page.getByRole('button', { name: /Play 24 Stems/ });
  expect(title!.y + title!.height).toBeLessThan(label!.y);
  expect(label!.y + label!.height).toBeLessThan(
    (await poster.boundingBox())!.y
  );
  const artwork = poster.locator('img');
  await expect(artwork).toHaveAttribute('sizes', /vw/);
  await expect
    .poll(() => artwork.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const selected = await artwork.evaluate(
    (img: HTMLImageElement) => img.currentSrc
  );
  await poster.click();
  const film = page.getByRole('dialog', { name: '24 Stems' });
  await expect(film.locator('video')).toHaveAttribute(
    'src',
    '/demo/showcase.mp4'
  );
  await film.getByRole('button', { name: /Show transcript/ }).click();
  await expect(film).toContainText('[Bouncy instrumental music]');
  await expect(film.locator('video')).toHaveJSProperty('poster', selected);
  await film.getByRole('button', { name: 'Close film' }).click();
  await expect(poster).toBeFocused();
});
