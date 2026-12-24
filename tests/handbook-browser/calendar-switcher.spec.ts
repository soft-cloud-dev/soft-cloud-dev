import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const origin = "https://calendar.test";
const fixture = process.env.CALENDAR_EVIDENCE;
const events = ["2026-10-29", "2026-12-03"].map((start, i) => ({
  id: "edge" + i,
  title: "Boundary " + i,
  allDay: true,
  start,
  end: i ? "2026-12-04" : "2026-10-30",
  version: 1,
  category: "work",
}));

async function mount(
  page: Page,
  mode = "alpine",
  options = { view: "month", prefix: "/lab", lang: "en" },
  sessionGate?: Promise<void>,
) {
  const requests: string[] = [],
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (/content security policy/i.test(m.text())) errors.push(m.text());
  });
  await page.clock.setFixedTime(new Date("2026-11-15T12:00:00Z"));
  await page.route("**/*", async (r) => {
    const url = new URL(r.request().url()),
      path = url.pathname;
    requests.push(path);
    if (url.origin !== origin) return r.abort();
    if (path.endsWith("/calendar/"))
      return r.fulfill({
        contentType: "text/html",
        headers: { "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'" },
        body:
          '<!doctype html><html lang="' +
          options.lang +
          '"><body style="margin:0"><main></main></body></html>',
      });
    if (path === "/v1/auth/session") {
      if (sessionGate) await sessionGate;
      else await new Promise((resolve) => setTimeout(resolve, 150));
      return r.fulfill({
        json: {
          authenticated: true,
          csrfToken: "test",
          expiresAt: "2026-12-25T00:00:00Z",
          user: { uid: "tester", principal: "tester@softcloud.dev", displayName: "Test", timezone: "UTC" },
        },
      });
    }
    if (path.startsWith("/v1/calendar/events"))
      return r.fulfill({ json: { events, deletedIds: [], syncToken: "rev_1" } });
    if (path.endsWith("/softcloud-account-config.json")) return r.fulfill({ json: { apiBaseUrl: origin } });
    const file = path.slice(options.prefix.length + 1);
    if (file.startsWith("vendor/") && mode === "failed") return r.abort();
    if (/^(widgets|static|vendor)\/[\w./-]+$/.test(file) && !file.includes(".."))
      return r.fulfill({ path: (process.env.CALENDAR_BUILD ?? "_build/html") + "/" + file });
    await r.abort();
  });
  await page.goto(origin + options.prefix + "/calendar/");
  await page.evaluate(
    async ({ mode, options }) => {
      const w = window as any;
      w.__SC_ROOT_BASE_URL__ = options.prefix;
      w.SoftCloudAccount = {};
      w.model = {
        get: (key: string) =>
          (({ view: options.view, viewSwitcher: mode === "failed" ? "alpine" : mode }) as any)[key],
      };
      const mod = await import(options.prefix + "/widgets/calendar-app.mjs");
      w.renderCalendar = mod.default.render;
      w.cleanup = w.renderCalendar({ model: w.model, el: document.querySelector("main") });
    },
    { mode, options },
  );
  if (!sessionGate) await expect(page.getByRole("tab").first()).toBeVisible();
  return { requests, errors };
}

for (const mode of ["legacy", "alpine"]) {
  test(mode + " view changes retain shell and one selected tab", async ({ page }) => {
    const { requests, errors } = await mount(page, mode);
    await expect(page.locator(".sc-cal")).toHaveAttribute("data-view-switcher", mode);
    const tabs = page.getByRole("tab");
    const toolbar = await page.locator(".sc-cal-toolbar").elementHandle();
    for (const i of [1, 2, 0]) {
      await tabs.nth(i).click();
      await expect(page.getByRole("tab", { selected: true })).toHaveCount(1);
      await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
      await expect(
        page.locator([".sc-cal-month-grid", ".sc-cal-week-grid", ".sc-cal-day-view"][i]),
      ).toBeVisible();
      expect(await toolbar!.evaluate((el) => el.isConnected)).toBe(true);
    }
    expect(requests.some((p) => p.includes("/vendor/alpine/"))).toBe(mode === "alpine");
    expect(errors).toEqual([]);
  });
}

test("keyboard activation, focus, wrapping and panel relationship", async ({ page }) => {
  await mount(page);
  const tabs = page.getByRole("tab");
  await tabs.first().focus();
  for (const [key, i] of [
    ["ArrowLeft", 2],
    ["ArrowRight", 0],
    ["End", 2],
    ["Home", 0],
    ["ArrowRight", 1],
  ] as const) {
    await page.keyboard.press(key);
    await expect(tabs.nth(i)).toBeFocused();
    await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
    expect(await tabs.evaluateAll((items) => items.map((el) => (el as HTMLElement).tabIndex))).toEqual(
      [0, 1, 2].map((n) => (n === i ? 0 : -1)),
    );
    await expect(page.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      (await tabs.nth(i).getAttribute("id")) as string,
    );
  }
});

test("capture view geometry and focus", async ({ page, browser }) => {
  test.setTimeout(120000);
  test.skip(!fixture, "Set CALENDAR_EVIDENCE to record baseline");
  mkdirSync(fixture!, { recursive: true });
  const mode = process.env.CALENDAR_MODE || "legacy";
  const { requests, errors } = await mount(page, mode);
  await expect(page.locator(".sc-cal-pill")).toHaveCount(2);
  const rows = [];
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [550, 834],
    [638, 834],
    [639, 834],
    [640, 834],
    [641, 834],
    [768, 1024],
    [780, 834],
    [899, 834],
    [900, 834],
    [901, 834],
    [1024, 768],
    [1166, 834],
    [1194, 834],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const measure = () =>
      page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect().toJSON();
        return {
          toolbar: box(".sc-cal-toolbar"),
          status: box(".sc-cal-status-bar"),
          grid: box(".sc-cal-main"),
          overflow: document.documentElement.scrollWidth - innerWidth,
          focus: document.activeElement?.textContent?.slice(0, 12),
        };
      });
    const views = [];
    for (const i of [1, 2, 0]) {
      await page.getByRole("tab").nth(i).click();
      views.push(await measure());
    }
    await page.locator(".sc-cal-pill").first().click();
    const inspector = await measure();
    if ([320, 1166, 1440].includes(width))
      await page.screenshot({ path: fixture + "/" + width + ".png", fullPage: true });
    await page.keyboard.press("Escape");
    rows.push({ width, height, views, inspector });
  }
  const markup = await page.locator(".sc-cal-tablist").evaluate((el) => el.outerHTML);
  const timings = await page.evaluate(async () => {
    const tabs = document.querySelectorAll<HTMLButtonElement>(".sc-cal-tab");
    const samples = [];
    for (let n = 0; n < 54; n++) {
      const t = performance.now();
      tabs[(n + 1) % 3].click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (n >= 4) samples.push(performance.now() - t);
    }
    return samples;
  });
  writeFileSync(
    fixture + "/measurements.json",
    JSON.stringify({ browser: browser.version(), mode, rows, markup, timings, requests, errors }, null, 2),
  );
  expect(errors).toEqual([]);
});

test("failed Alpine import leaves one working local switcher", async ({ page }) => {
  const { errors } = await mount(page, "failed");
  await expect(page.locator(".sc-cal")).toHaveAttribute("data-view-switcher", "legacy");
  await page.getByRole("tab").last().click();
  await expect(page.locator(".sc-cal-day-view")).toBeVisible();
  expect(errors).toEqual([]);
});

test("embedded views isolate state and release queued effects on abort", async ({ page }) => {
  const { errors } = await mount(page);
  await page.evaluate(() => {
    const w = window as any;
    history.replaceState(null, "", "/notebooks/example");
    sessionStorage.setItem("sc-cal-view", "day");
    w.abort = new AbortController();
    const el = document.body.appendChild(document.createElement("section"));
    w.stop = w.renderCalendar({ model: w.model, el, signal: w.abort.signal });
  });
  const a = page.locator("main"),
    b = page.locator("body > section").last();
  await expect(b.locator(".sc-cal-month-grid")).toBeVisible();
  await b.getByRole("tab").nth(1).click();
  await expect(b.locator(".sc-cal-week-grid")).toBeVisible();
  await expect(a.locator(".sc-cal-month-grid")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("sc-cal-view"))).toBe("day");
  expect(await page.getByRole("tab").evaluateAll((els) => new Set(els.map((e) => e.id)).size)).toBe(6);
  expect(
    await page.evaluate(async () => {
      const w = window as any;
      const tabs = document.querySelectorAll<HTMLButtonElement>("body > section .sc-cal-tab");
      tabs[2].click();
      w.abort.abort();
      w.stop();
      const before = document.querySelector("body > section .sc-cal")!.outerHTML;
      tabs[0].click();
      await new Promise((resolve) => setTimeout(resolve, 30));
      return before === document.querySelector("body > section .sc-cal")!.outerHTML && !w.Alpine;
    }),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("leading and trailing event selection, toolbar and theme isolation", async ({ page }) => {
  const { requests } = await mount(page);
  const toolbar = page.locator(".sc-cal-toolbar");
  for (const i of [0, 1]) {
    const before = await toolbar.boundingBox();
    await page.locator(".sc-cal-pill").nth(i).click();
    await expect(page.locator(".sc-cal-details__title")).toHaveText("Boundary " + i);
    expect(await toolbar.boundingBox()).toEqual(before);
    await page.keyboard.press("Escape");
  }
  await page.locator(".sc-cal-toolbar .sc-cal-btn--primary").click();
  const draft = page.locator("#sc-cal-f-title");
  await draft.fill("Unsaved draft");
  const network = requests.filter((p) => p.startsWith("/v1/"));
  const grid = await page.locator(".sc-cal-month-grid").elementHandle();
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await expect(page.locator(".sc-cal")).toHaveAttribute("data-theme", "dark");
  await expect(draft).toHaveValue("Unsaved draft");
  expect(await grid!.evaluate((el) => el.isConnected)).toBe(true);
  expect(requests.filter((p) => p.startsWith("/v1/"))).toEqual(network);
});

test("offline API on fresh mount cannot enable writes from a session hint", async ({ page }) => {
  await mount(page);
  await expect(page.locator(".sc-cal-pill")).toHaveCount(2);
  await page.route("**/v1/**", (r) => r.abort("internetdisconnected"));
  await page.reload();
  await page.evaluate(async () => {
    const path = "/lab/widgets/calendar-app.mjs";
    const w = window as any;
    w.SoftCloudAccount = {};
    w.__SC_ROOT_BASE_URL__ = "/lab";
    (await import(path)).default.render({
      el: document.querySelector("main"),
      model: { get: () => undefined },
    });
  });
  await expect(page.locator(".sc-cal-pill")).toHaveCount(2);
  await expect(page.locator(".sc-cal-toolbar .sc-cal-btn--primary")).toBeDisabled();
  await page.getByRole("tab").nth(1).click();
  await expect(page.locator(".sc-cal-week-grid")).toBeVisible();
});

test("localized view switches keep toolbar height at container boundaries", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await mount(page, "alpine", { prefix: "", view: "invalid", lang: "en" });
  await expect(page.locator(".sc-cal-month-grid")).toBeVisible();
  const shifts = await page.evaluate(async () => {
    const host = document.querySelector("main")!;
    const toolbar = document.querySelector(".sc-cal-toolbar")!;
    const tabs = document.querySelectorAll<HTMLButtonElement>(".sc-cal-tab");
    const result = [];
    for (const lang of ["en", "pl", "de", "es", "fr"]) {
      document.documentElement.lang = lang;
      for (const width of [320, 390, 638, 639, 640, 641, 899, 900, 901, 1166, 1440]) {
        host.style.width = width + "px";
        const heights = [];
        for (const i of [1, 2, 0]) {
          tabs[i].click();
          await Promise.resolve();
          heights.push(toolbar.getBoundingClientRect().height);
        }
        if (new Set(heights).size !== 1) result.push({ width, lang, heights });
      }
    }
    return result;
  });
  expect(shifts).toEqual([]);
});

test("handbook session choice survives remount and one input writes once", async ({ page }) => {
  await mount(page);
  await page.evaluate(() => {
    const w = window as any;
    const set = Storage.prototype.setItem;
    w.writes = [];
    Storage.prototype.setItem = function (key, value) {
      if (key === "sc-cal-view") w.writes.push(value);
      set.call(this, key, value);
    };
  });
  await page.getByRole("tab").first().press("ArrowRight");
  await expect(page.locator(".sc-cal-week-grid")).toBeVisible();
  expect(await page.evaluate(() => (window as any).writes)).toEqual(["week"]);
  await page.evaluate(() => {
    const w = window as any;
    w.cleanup();
    w.cleanup = w.renderCalendar({ model: w.model, el: document.querySelector("main") });
  });
  await expect(page.locator(".sc-cal-week-grid")).toBeVisible();
  expect(await page.evaluate(() => (window as any).writes)).toEqual(["week"]);
});

test("late session response after disposal cannot activate a removed view", async ({ page }) => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requested = page.waitForRequest("**/v1/auth/session");
  const { requests, errors } = await mount(page, "alpine", undefined, blocked);
  await requested;
  await expect(page.getByRole("tab")).toHaveCount(0);
  const old = await page.evaluate(() => {
    (window as any).cleanup();
    return document.querySelector("main")!.outerHTML;
  });
  const response = page.waitForResponse("**/v1/auth/session");
  release();
  await (await response).finished();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await page.locator("main").evaluate((el) => el.outerHTML)).toBe(old);
  expect(requests.some((p) => p.startsWith("/v1/calendar/"))).toBe(false);
  expect(errors).toEqual([]);
});
