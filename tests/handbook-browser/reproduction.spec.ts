import { test, expect, type Page } from '@playwright/test';

async function stubAccountApi(page: Page) {
  await page.route('https://api.softcloud.dev/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"authenticated":false}',
    })
  );
}

test.describe('UX-03 · Local reproduction path & version comparison recovery', () => {
  test('UX-03: experiment notebook exposes pre-execution metadata, standalone note, and #reproduce-locally', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });

    const text = await page.locator('main article').innerText();
    expect(text).toContain('Ubuntu 24.04 LTS');
    expect(text).toContain('CPython 3.12.14');
    expect(text).toContain('3.12.14');
    expect(text).toContain('requirements.lock');
    expect(text).toContain('tools/check_profile.py');
    await expect(page.locator('#reproduce-locally')).toBeVisible();
    await expect(page.locator('a.sc-nb-download')).toHaveAttribute('download', 'experiment.ipynb');
    expect(text).not.toContain('SOFTCLOUD_PUBLISHED_REV');
  });

  test('UX-03: compare dialog handles match, mismatch, empty, malformed, and setup link recovery', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });

    const compareBtn = page.locator('[data-name="outputs-container"] button.sc-nb-compare');
    await expect(compareBtn).toBeVisible();
    await compareBtn.click();

    const detail = page.locator('dialog#detail');
    const input = detail.locator('input[type="search"]');
    const out = detail.locator('output');
    await expect(detail).toBeVisible();
    await expect(input).toBeFocused();
    await expect(out).toHaveText('');

    // Match
    await input.fill('CPython 3.12.14');
    await expect(out.locator('.sc-compare-status.is-match')).toBeVisible();

    // Malformed -> shows error and setup link
    await input.fill('not-a-version');
    await expect(out.locator('.sc-compare-status.is-invalid')).toBeVisible();
    await expect(out.locator('a.compare-setup-link')).toHaveAttribute('href', '/experiment/#reproduce-locally');

    // Empty clears output
    await input.fill('');
    await expect(out).toHaveText('');

    // Mismatch 3.12.13 -> follow setup recovery link to #reproduce-locally
    await input.fill('3.12.13');
    await expect(out.locator('.sc-compare-status.is-mismatch')).toContainText('mismatch');
    await out.locator('a.compare-setup-link').click();
    await expect(detail).toBeHidden();
    await expect(page).toHaveURL(/#reproduce-locally$/);
    await expect(page.locator('#reproduce-locally')).toBeVisible();
  });
});
