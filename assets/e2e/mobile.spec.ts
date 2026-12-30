import type { Page } from '@playwright/test';

import { expect, test } from '@playwright/test';

import { mockChallenge } from './challenge';
import { siteNav } from '../app/(site)/_components/siteNav';

// Phone checks for the marketing, sign-up and sign-in pages. They fail when
// a page scrolls sideways, when a tap target is smaller than 44x44, or when
// a phone visitor can no longer get from the home page through the sign-up
// form.

const widths = [320, 375, 390, 430];

const pages = [
  '/',
  '/pricing',
  '/faq',
  '/signup',
  '/login',
  '/reset-password',
  '/contact',
  '/privacy',
  '/tos',
];

const MIN_TARGET = 44;

async function settle(page: Page) {
  await page.waitForLoadState('load');
  // Let web fonts and the first client render finish before measuring.
  await page.evaluate(() => document.fonts.ready);
}

// Interactive elements smaller than 44x44. A link inside a sentence is left
// out, as WCAG 2.5.8 allows, unless it has been given its own hit area.
async function undersizedTargets(page: Page) {
  return page.evaluate((min) => {
    const selector =
      'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=tab], [role=switch]';
    const failures: string[] = [];

    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (
        rect.width === 0 ||
        rect.height === 0 ||
        style.visibility === 'hidden' ||
        // False inside a closed <details>, whose content keeps its size.
        !el.checkVisibility() ||
        el.closest('[aria-hidden="true"]') ||
        el.closest('iframe')
      ) {
        continue;
      }

      const parentText = el.parentElement?.innerText.trim() ?? '';
      const ownText = el.innerText?.trim() ?? '';
      const inSentence =
        el.tagName === 'A' &&
        style.display === 'inline' &&
        parentText.length > ownText.length + 8;
      if (inSentence) continue;

      // A switch is measured by its label, which is what receives the tap.
      const box =
        el.getAttribute('role') === 'switch'
          ? (el.closest('label') ?? el).getBoundingClientRect()
          : rect;

      if (box.width < min - 0.5 || box.height < min - 0.5) {
        const name = (el.getAttribute('aria-label') || ownText || el.id).slice(
          0,
          40
        );
        failures.push(
          `${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}x${Math.round(box.height)}`
        );
      }
    }

    return [...new Set(failures)];
  }, MIN_TARGET);
}

// Visible content that extends past the left or right edge of the screen.
// Decorative art and the inside of sideways-scrolling rows are left out.
async function cutOffContent(page: Page) {
  return page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const failures: string[] = [];

    const scrollsSideways = (el: Element) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowX;
        if (overflow === 'auto' || overflow === 'scroll') return true;
      }
      return false;
    };

    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (
        el.closest('[aria-hidden="true"], svg, nextjs-portal') ||
        !el.checkVisibility() ||
        scrollsSideways(el)
      ) {
        continue;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > viewport + 1 || rect.left < -1) {
        failures.push(
          `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)} ${Math.round(rect.left)}..${Math.round(rect.right)}`
        );
      }
    }

    return failures.slice(0, 8);
  });
}

for (const width of widths) {
  test.describe(`phone, ${width}px wide`, () => {
    test.use({
      viewport: { width, height: width === 320 ? 568 : 760 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });

    for (const path of pages) {
      test(`${path} does not scroll sideways`, async ({ page }) => {
        await page.goto(path);
        await settle(page);

        const measured = await page.evaluate(() => {
          window.scrollTo(500, 0);
          const scrolledTo = window.scrollX;
          window.scrollTo(0, 0);
          return {
            content: document.documentElement.scrollWidth,
            viewport: document.documentElement.clientWidth,
            scrolledTo,
          };
        });

        expect(measured.content).toBeLessThanOrEqual(measured.viewport);
        expect(measured.scrolledTo).toBe(0);
        if (path === '/signup') {
          // The captcha loads from another site, so give its holder the
          // widget's size (303x78) whether or not it has arrived.
          await page.locator('#captcha').evaluate((input) => {
            const holder = input.previousElementSibling as HTMLElement;
            holder.style.cssText =
              'width:303px;height:78px;flex:none;overflow:hidden';
          });
        }

        // The site layout hides overflow, so also look for content that is
        // cut off at the edge of the screen instead of scrolling.
        expect(await cutOffContent(page)).toEqual([]);
      });

      test(`${path} has no tap target under 44x44`, async ({ page }) => {
        await page.goto(path);
        await settle(page);

        expect(await undersizedTargets(page)).toEqual([]);
      });
    }

    test('the menu lists every page and takes the visitor there', async ({
      page,
    }) => {
      await page.goto('/faq');
      await settle(page);

      const button = page.getByRole('button', { name: 'Menu' });
      const menu = page.getByRole('navigation', { name: 'Menu' });
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeHidden();

      await button.tap();
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      for (const link of siteNav.flatMap((group) => group.links)) {
        const item = menu.getByRole('link', { name: link.name, exact: true });
        await expect(item).toBeInViewport({ ratio: 1 });
        await expect(item).toHaveAttribute('href', link.href);
      }
      const banner = page.getByRole('banner');
      await expect(banner.getByRole('link', { name: 'Sign in' })).toBeVisible();
      await expect(
        banner.getByRole('link', { name: 'Start for free' })
      ).toHaveCount(1);

      expect(await undersizedTargets(page)).toEqual([]);
      expect(await cutOffContent(page)).toEqual([]);

      // Escape closes it and hands focus back to the button.
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(button).toBeFocused();

      // Choosing a page goes there and closes the menu.
      await button.tap();
      await menu.getByRole('link', { name: 'Pricing' }).tap();
      await expect(page).toHaveURL(/\/pricing$/);
      await expect(menu).toBeHidden();

      // A tap outside closes it too.
      await button.tap();
      await expect(menu).toBeVisible();
      await page.touchscreen.tap(width / 2, (width === 320 ? 568 : 760) - 20);
      await expect(menu).toBeHidden();
    });

    test('the sample inbox keeps 44px controls in each view', async ({
      page,
    }) => {
      await page.goto('/');
      await settle(page);
      await page.getByRole('link', { name: 'searchable inbox' }).tap();
      const search = page.getByRole('searchbox', {
        name: 'Search sample inbox',
      });
      await search.fill('belt');
      await expect(
        page.getByRole('list', { name: 'Sample requests' }).getByRole('button')
      ).toHaveCount(2);
      expect(await undersizedTargets(page)).toEqual([]);
      await page.getByRole('button', { name: /Lena Ortiz/ }).tap();
      await page.getByText('All submitted fields').tap();
      expect(await undersizedTargets(page)).toEqual([]);
      await page.getByRole('button', { name: 'Preview reply' }).tap();
      await expect(page.getByRole('dialog')).toContainText(
        'Which model do you use?'
      );
      expect(await undersizedTargets(page)).toEqual([]);
    });

    test('the mobile reader returns focus to the selected request', async ({
      page,
    }) => {
      await page.goto('/');
      await settle(page);
      const row = page.getByRole('button', { name: /Lena Ortiz/ });
      await row.tap();
      const detail = page.getByRole('heading', { name: 'Lena Ortiz' });
      await expect(detail).toBeInViewport();
      const back = page.getByRole('button', { name: 'Back to inbox' });
      await expect(back).toBeFocused();
      await back.tap();
      await expect(detail).toBeHidden();
      await expect(row).toBeFocused();
      await expect(row).toBeInViewport();
    });

    test('a visitor can reach and complete the sign-up form', async ({
      page,
    }) => {
      await page.route('https://js.hcaptcha.com/**', mockChallenge);
      await page.goto('/');
      await settle(page);

      // On the first screen of the home page: one tap, or two through the
      // menu on the narrowest phones, where the header has no room for it.
      if (width < 375) {
        await page.getByRole('button', { name: 'Menu' }).tap();
      }
      const start = page
        .getByRole('banner')
        .getByRole('link', { name: 'Start for free' });
      await expect(start).toBeInViewport();
      await start.tap();
      await expect(page).toHaveURL(/\/signup$/);
      await settle(page);

      // The first field is on the first screen, and is an email field.
      const email = page.getByLabel('Email');
      await expect(email).toBeInViewport({ ratio: 1 });
      await expect(email).toHaveAttribute('type', 'email');
      await expect(email).toHaveAttribute('autocomplete', 'email');
      await expect(email).toHaveAttribute('autocapitalize', 'none');

      const fields = [
        [email, 'ada@example.test'],
        [page.getByLabel('Full name'), 'Ada Lovelace'],
        [page.getByLabel('Password', { exact: true }), 'correct-horse-9'],
        [page.getByLabel('Confirm password'), 'correct-horse-9'],
      ] as const;

      for (const [field, value] of fields) {
        // Text under 16px makes iOS Safari zoom the page on focus.
        const fontSize = await field.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize)
        );
        expect(fontSize).toBeGreaterThanOrEqual(16);

        await field.tap();
        await field.fill(value);
      }

      // Leave the challenge unanswered. Show how to finish without losing input.
      const submit = page.getByRole('button', { name: 'Create account' });
      await submit.scrollIntoViewIfNeeded();
      await submit.tap();

      await expect(page.locator('[id="captcha.error"]')).toContainText(
        'Complete the verification challenge.'
      );
      await expect(email).toHaveValue('ada@example.test');
      await expect(page.getByLabel('Full name')).toHaveValue('Ada Lovelace');
    });
  });
}

test.describe('phone, password reset', () => {
  test.use({
    viewport: { width: 390, height: 760 },
    hasTouch: true,
    isMobile: true,
  });

  test('the reset form asks for an email with the email keyboard', async ({
    page,
  }) => {
    await page.goto('/reset-password');

    const email = page.getByLabel('Email');
    await expect(email).toHaveAttribute('type', 'email');
    await expect(email).toHaveAttribute('autocomplete', 'email');
  });
});
