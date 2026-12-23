import { test, expect } from '@playwright/test';

declare global {
  interface Window {
    SoftCloudTheme?: {
      setTheme: (theme: 'light' | 'dark' | 'auto') => void;
    };
  }
}

function getRelativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  const l1 = getRelativeLuminance(fg);
  const l2 = getRelativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test.describe('Design Tokens & Style Preview scoped theme and iPad layout', () => {
  test('scoped light and dark preview cards retain local colors across site theme toggles', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const response = await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
    expect(response?.ok()).toBeTruthy();

    await page.waitForFunction(() => typeof window.SoftCloudTheme === 'object' && document.readyState === 'complete');

    const snapshot = async () =>
      page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d')!;
        const toRgb = (cssColor: string): [number, number, number] => {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = cssColor;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          return [r, g, b];
        };
        const panels = Array.from(document.querySelectorAll('.sc-token-panel'));
        return panels.map((panel) => {
          const card = panel.querySelector('.sc-token-panel-card') as HTMLElement;
          const signal = panel.querySelector('.sc-token-panel-signal') as HTMLElement;
          const softcloudUi = panel.querySelector('.sc-token-panel-topline strong') as HTMLElement;
          const readable = panel.querySelector('.sc-token-panel-split strong') as HTMLElement;
          const success = panel.querySelector('.sc-token-panel-signal strong') as HTMLElement;
          const link = panel.querySelector('.sc-token-panel-link') as HTMLElement;
          return {
            className: panel.className,
            cardBg: getComputedStyle(card).backgroundColor,
            cardBgRgb: toRgb(getComputedStyle(card).backgroundColor),
            signalBgRgb: toRgb(getComputedStyle(signal).backgroundColor),
            softcloudUiColor: getComputedStyle(softcloudUi).color,
            softcloudUiRgb: toRgb(getComputedStyle(softcloudUi).color),
            readableColor: getComputedStyle(readable).color,
            readableRgb: toRgb(getComputedStyle(readable).color),
            successColor: getComputedStyle(success).color,
            successRgb: toRgb(getComputedStyle(success).color),
            linkColor: getComputedStyle(link).color,
            linkRgb: toRgb(getComputedStyle(link).color),
          };
        });
      });

    await page.evaluate(() => window.SoftCloudTheme?.setTheme('light'));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const inLightSite = await snapshot();

    await page.evaluate(() => window.SoftCloudTheme?.setTheme('dark'));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const inDarkSite = await snapshot();

    expect(inLightSite).toHaveLength(2);
    expect(inDarkSite).toHaveLength(2);
    expect(inDarkSite).toEqual(inLightSite);

    const [lightCard, darkCard] = inLightSite;
    expect(lightCard.className).toContain('wa-light');
    expect(darkCard.className).toContain('wa-dark');
    expect(lightCard.softcloudUiColor).not.toBe(darkCard.softcloudUiColor);
    expect(lightCard.readableColor).not.toBe(darkCard.readableColor);
    expect(lightCard.successColor).not.toBe(darkCard.successColor);

    for (const card of [lightCard, darkCard]) {
      expect(contrastRatio(card.softcloudUiRgb, card.cardBgRgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(card.readableRgb, card.cardBgRgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(card.successRgb, card.signalBgRgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(card.linkRgb, card.cardBgRgb)).toBeGreaterThanOrEqual(4.5);
    }
  });

  for (const width of [768, 820]) {
    test(`at iPad portrait width (${width}px), previews stay side by side with Success below description in both site themes`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1024 });
      const response = await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
      expect(response?.ok()).toBeTruthy();

      await page.waitForFunction(() => typeof window.SoftCloudTheme === 'object' && document.readyState === 'complete');

      for (const siteTheme of ['light', 'dark'] as const) {
        await page.evaluate((mode) => window.SoftCloudTheme?.setTheme(mode), siteTheme);
        await expect(page.locator('html')).toHaveAttribute('data-theme', siteTheme);
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

        const layout = await page.evaluate(() => {
          const canvas = document.createElement('canvas');
          canvas.width = 1;
          canvas.height = 1;
          const ctx = canvas.getContext('2d')!;
          const toRgb = (cssColor: string): [number, number, number] => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = cssColor;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
            return [r, g, b];
          };
          const panels = Array.from(document.querySelectorAll('.sc-token-panel'));
          const getWrappedLines = (el: Element): string[] => {
            const textNode = el.firstChild;
            if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return [el.textContent ?? ''];
            const range = document.createRange();
            const lines: string[] = [];
            let prevTop: number | null = null;
            let current = '';
            const content = textNode.textContent ?? '';
            for (let i = 0; i < content.length; i++) {
              range.setStart(textNode, i);
              range.setEnd(textNode, i + 1);
              const rect = range.getBoundingClientRect();
              if (prevTop !== null && Math.abs(rect.top - prevTop) > 2) {
                lines.push(current);
                current = '';
              }
              current += content[i];
              prevTop = rect.top;
            }
            if (current) lines.push(current);
            return lines;
          };

          return {
            docOverflow: document.documentElement.scrollWidth > window.innerWidth,
            panels: panels.map((panel) => {
              const card = panel.querySelector('.sc-token-panel-card') as HTMLElement;
              const split = panel.querySelector('.sc-token-panel-split') as HTMLElement;
              const desc = split.children[0] as HTMLElement;
              const signal = split.children[1] as HTMLElement;
              const softcloudUi = panel.querySelector('.sc-token-panel-topline strong') as HTMLElement;
              const readable = desc.querySelector('strong') as HTMLElement;
              const descCopy = desc.querySelector('span') as HTMLElement;
              const success = signal.querySelector('strong') as HTMLElement;
              const panelRect = panel.getBoundingClientRect();
              const descRect = desc.getBoundingClientRect();
              const signalRect = signal.getBoundingClientRect();
              return {
                className: panel.className,
                panelBox: { x: panelRect.x, y: panelRect.y, width: panelRect.width },
                descBox: { x: descRect.x, y: descRect.y, bottom: descRect.bottom, width: descRect.width },
                signalBox: { x: signalRect.x, y: signalRect.y, bottom: signalRect.bottom, width: signalRect.width },
                cardBgRgb: toRgb(getComputedStyle(card).backgroundColor),
                signalBgRgb: toRgb(getComputedStyle(signal).backgroundColor),
                softcloudUiColor: getComputedStyle(softcloudUi).color,
                softcloudUiRgb: toRgb(getComputedStyle(softcloudUi).color),
                readableColor: getComputedStyle(readable).color,
                readableRgb: toRgb(getComputedStyle(readable).color),
                successColor: getComputedStyle(success).color,
                successRgb: toRgb(getComputedStyle(success).color),
                readableLines: getWrappedLines(readable),
                descCopyLines: getWrappedLines(descCopy),
              };
            }),
          };
        });

        expect(layout.docOverflow).toBe(false);
        expect(layout.panels).toHaveLength(2);
        const [lightPanel, darkPanel] = layout.panels;

        // Previews stay side by side
        expect(Math.abs(lightPanel.panelBox.y - darkPanel.panelBox.y)).toBeLessThanOrEqual(4);
        expect(darkPanel.panelBox.x).toBeGreaterThan(lightPanel.panelBox.x);

        // Local theme colors remain distinct and high-contrast
        expect(lightPanel.softcloudUiColor).not.toBe(darkPanel.softcloudUiColor);
        expect(lightPanel.readableColor).not.toBe(darkPanel.readableColor);
        expect(lightPanel.successColor).not.toBe(darkPanel.successColor);

        for (const panel of layout.panels) {
          expect(contrastRatio(panel.softcloudUiRgb, panel.cardBgRgb)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(panel.readableRgb, panel.cardBgRgb)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(panel.successRgb, panel.signalBgRgb)).toBeGreaterThanOrEqual(4.5);

          // Success panel sits below the description
          expect(panel.signalBox.y).toBeGreaterThanOrEqual(panel.descBox.bottom - 1);

          // Description text wraps only at word boundaries (no mid-word splits)
          for (const lines of [panel.readableLines, panel.descCopyLines]) {
            for (let i = 0; i < lines.length - 1; i++) {
              expect(lines[i].endsWith(' '), `Mid-word line break in ${JSON.stringify(lines)}`).toBe(true);
            }
          }
        }
      }
    });
  }
});
