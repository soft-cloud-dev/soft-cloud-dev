import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";

let mockUrl = "";
let mockProc: ReturnType<typeof spawn> | null = null;

async function waitForServer(url: string, timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(`${url}/v1/auth/session`);
      if (resp.ok) return;
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Mock server did not start at ${url}`);
}

test.beforeAll(async ({}, workerInfo) => {
  const port = 4185 + workerInfo.workerIndex;
  mockUrl = `http://127.0.0.1:${port}`;
  mockProc = spawn(process.execPath, ["scripts/mock-account-server.mjs"], {
    env: {
      ...process.env,
      PORT: String(port),
      ALLOWED_ORIGIN: "http://127.0.0.1:4174",
    },
    stdio: "ignore",
  });
  await waitForServer(mockUrl);
});

test.afterAll(() => {
  mockProc?.kill();
  mockProc = null;
});

test.beforeEach(async ({ page }) => {
  await fetch(`${mockUrl}/__test__/reset`, { method: "POST" });
  await page.addInitScript((apiBaseUrl) => {
    (window as unknown as Record<string, unknown>).__SC_ACCOUNT_CONFIG__ = {
      apiBaseUrl,
      realm: "softcloud.dev",
      authMode: "bff-credentials",
      freeipaPortalUrl: "https://ipa.softcloud.dev/ipa/ui",
      syncIntervalMs: 60000,
    };
  }, mockUrl);
});

for (const prefix of ["", "/pl", "/de", "/es", "/fr"]) {
  test(`Account controls stay legible on Overview and Calendar (${prefix || "en"})`, async ({ page }) => {
    await page.goto(`${prefix}/`);
    const trigger = page.locator("#sc-account-trigger");
    const dialog = page.locator("#sc-auth-dialog");
    await expect(trigger).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const toolbar = page.locator("header.toolbar");
      expect(await toolbar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      if (width > 760) {
        await expect(trigger.locator(".sc-acc-trigger__label")).toBeVisible();
        await expect(trigger).toHaveCSS("font-size", "14px");
      }
      await trigger.click();
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('label[for="sc-auth-username"]')).toHaveCSS("font-size", "14px");
      await expect(dialog.locator("#sc-auth-username")).toHaveCSS("font-size", "16px");
      await expect(dialog.locator("#sc-auth-password")).toHaveCSS("font-size", "16px");
      await dialog.locator(".sc-auth-otp-details summary").click();
      await expect(dialog.locator("#sc-auth-otp")).toHaveCSS("font-size", "16px");
      expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await dialog.locator(".sc-auth-otp-details summary").click();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }

    await page.locator('#sidebar a:has(.icon.calendar)').click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/calendar/?$`));
    const gate = page.locator(".sc-cal-gate");
    await expect(gate).toBeVisible();
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await gate.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const button = gate.getByRole("button");
    expect(await button.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await page.locator(".myst-top-nav-menu-button").click();
    await expect(page.locator(".myst-primary-sidebar-footer .sc-acc-trigger__label")).toBeVisible();
  });
}

test("FreeIPA sign-in modal, validation, session persistence, and sign-out", async ({ page }) => {
  await page.goto("/");
  const trigger = page.locator("#sc-account-trigger");
  await expect(trigger).toBeVisible();
  await expect(trigger).toContainText("Sign in");

  await trigger.click();
  const dialog = page.locator("#sc-auth-dialog");
  await expect(dialog).toBeVisible();

  // Verify autofill semantics & show password toggle
  await expect(page.locator("#sc-auth-username")).toHaveAttribute("autocomplete", "username");
  await expect(page.locator("#sc-auth-password")).toHaveAttribute("autocomplete", "current-password");
  await page.locator(".sc-auth-pw-toggle").click();
  await expect(page.locator("#sc-auth-password")).toHaveAttribute("type", "text");
  await page.locator(".sc-auth-pw-toggle").click();
  await expect(page.locator("#sc-auth-password")).toHaveAttribute("type", "password");

  // Invalid credentials error
  await page.locator("#sc-auth-username").fill("alice");
  await page.locator("#sc-auth-password").fill("wrong-password");
  await page.locator(".sc-auth-submit").click();
  await expect(page.locator(".sc-auth-alert")).toBeVisible();

  // Successful login
  await page.locator("#sc-auth-password").fill("softcloud-dev-pass");
  await page.locator(".sc-auth-submit").click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toContainText("alice");

  // Open account dropdown & verify Calendar link
  await trigger.click();
  await expect(page.locator("#sc-account-dropdown")).toBeVisible();
  await expect(page.locator('#sc-account-dropdown a[href$="/calendar/"]')).toBeVisible();

  // Sign out
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(trigger).toContainText("Sign in");
});

test("Calendar gate, CRUD sync across reload, views, XSS safety, and offline queue", async ({ page, context }) => {
  await page.goto("/calendar/");
  await expect(page.locator(".sc-cal-gate")).toBeVisible();

  // Sign in from calendar gate button
  await page.locator(".sc-cal-gate").getByRole("button", { name: "Sign in with FreeIPA" }).click();
  await page.locator("#sc-auth-username").fill("alice@softcloud.dev");
  await page.locator("#sc-auth-password").fill("softcloud-dev-pass");
  await page.locator(".sc-auth-submit").click();

  await expect(page.locator(".sc-cal-gate")).toBeHidden();
  await expect(page.locator(".sc-cal-sync-pill")).toContainText("Synced");
  await expect(page.locator(".sc-cal-pill", { hasText: "FreeIPA Replica Check" })).toBeVisible();

  // Verify calendar.css actually applies (including inside MyST's open Shadow DOM)
  const layoutStyles = await page.evaluate(() => {
    const mount = document.getElementById("sc-cal-mount");
    const rootNode = mount?.shadowRoot || document;
    const grid = rootNode.querySelector(".sc-cal-month-grid");
    const statusBar = rootNode.querySelector(".sc-cal-status-bar");
    const calRoot = rootNode.querySelector(".sc-cal");
    return {
      hasShadow: Boolean(mount?.shadowRoot),
      gridDisplay: grid ? getComputedStyle(grid).display : "",
      gridColumns: grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length : 0,
      statusDisplay: statusBar ? getComputedStyle(statusBar).display : "",
      lightBg: calRoot ? getComputedStyle(calRoot).getPropertyValue("--sc-cal-bg").trim() : "",
    };
  });
  expect(layoutStyles.gridDisplay).toBe("grid");
  expect(layoutStyles.gridColumns).toBe(7);
  expect(layoutStyles.statusDisplay).toBe("flex");

  // Verify dark mode toggles cleanly inside Shadow DOM
  await page.evaluate(() => {
    document.documentElement.classList.add("dark");
    document.documentElement.setAttribute("data-theme", "dark");
  });
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const mount = document.getElementById("sc-cal-mount");
        const rootNode = mount?.shadowRoot || document;
        const calRoot = rootNode.querySelector(".sc-cal");
        return calRoot ? getComputedStyle(calRoot).getPropertyValue("--sc-cal-bg").trim() : "";
      })
    )
    .toBe("#0f1726");
  await page.evaluate(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.setAttribute("data-theme", "light");
  });
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const mount = document.getElementById("sc-cal-mount");
        const rootNode = mount?.shadowRoot || document;
        const calRoot = rootNode.querySelector(".sc-cal");
        return calRoot ? getComputedStyle(calRoot).getPropertyValue("--sc-cal-bg").trim() : "";
      })
    )
    .toBe("#ffffff");

  // Create a new event with HTML-like title to confirm XSS-safe text rendering
  const title = "Sync Test <img src=x onerror=window.__xss=1>";
  await page.locator(".sc-cal-toolbar").getByRole("button", { name: "+ New event" }).click();
  await page.locator("#sc-cal-f-title").fill(title);
  await page.locator("#sc-cal-f-loc").fill("Lab 2");
  await page.getByRole("button", { name: "Save event" }).click();

  await expect(page.locator(".sc-cal-pill", { hasText: title })).toBeVisible();
  const xssHit = await page.evaluate(() => Boolean((window as unknown as Record<string, unknown>).__xss));
  expect(xssHit).toBe(false);

  // Switch between Week and Day views
  await page.getByRole("tab", { name: "Week" }).click();
  await expect(page.locator(".sc-cal-week-grid")).toBeVisible();
  await expect(page.locator(".sc-cal-week-col")).toHaveCount(7);
  await page.locator(".sc-cal-week-card", { hasText: title }).click();
  const detailsPanel = page.locator(".sc-cal-details");
  await expect(detailsPanel).toBeVisible();
  await expect(detailsPanel.locator(".sc-cal-details__title")).toHaveText(title);
  await expect(detailsPanel).toContainText("Lab 2");
  await detailsPanel.getByRole("button", { name: "Close event details" }).click();
  await expect(detailsPanel).toBeHidden();

  await page.getByRole("tab", { name: "Day" }).click();
  await expect(page.locator(".sc-cal-day-view")).toBeVisible();
  await expect(page.locator(".sc-cal-event-card__title", { hasText: title })).toBeVisible();

  // Reload persists synced event from server
  await page.reload();
  await expect(page.locator(".sc-cal-sync-pill")).toContainText("Synced");
  await expect(page.locator(".sc-cal-event-card__title", { hasText: title })).toBeVisible();

  // Offline queue & reconnect sync
  await context.setOffline(true);
  await page.locator(".sc-cal-toolbar").getByRole("button", { name: "+ New event" }).click();
  await page.locator("#sc-cal-f-title").fill("Offline Queued Event");
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(page.locator(".sc-cal-sync-pill")).toContainText("Offline (1 pending)");

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".sc-cal-sync-pill")).toContainText("Synced");
  await expect(page.locator(".sc-cal-event-card__title", { hasText: "Offline Queued Event" })).toBeVisible();
});

test("MyST sidebar footer replaces Made with MyST with sc-account and opens menu upward", async ({ page }) => {
  await page.goto("/calendar/");
  const madeWithMyst = page.locator("a.myst-made-with-myst");
  await expect(madeWithMyst).toBeHidden();

  const footer = page.locator(".myst-primary-sidebar-footer");
  const host = footer.locator("#softcloud-account-menu-root.sc-acc-host--sidebar-footer");
  await expect(host).toBeAttached();

  const footerOpacity = await footer.evaluate((el) => getComputedStyle(el).opacity);
  expect(footerOpacity).toBe("1");

  const trigger = host.locator("#sc-account-trigger");
  await expect(trigger).toBeVisible();
  await trigger.click();

  await page.locator("#sc-auth-username").fill("alice");
  await page.locator("#sc-auth-password").fill("softcloud-dev-pass");
  await page.locator(".sc-auth-submit").click();
  await expect(trigger).toContainText("alice");

  await trigger.click();
  const menu = host.locator("#sc-account-dropdown");
  await expect(menu).toBeVisible();

  const triggerBox = await trigger.boundingBox();
  const menuBox = await menu.boundingBox();
  const sidebarBox = await page.locator(".myst-primary-sidebar-pointer").boundingBox();
  expect(triggerBox && menuBox && sidebarBox).toBeTruthy();
  if (triggerBox && menuBox && sidebarBox) {
    expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(triggerBox.y);
    expect(menuBox.x).toBeGreaterThanOrEqual(sidebarBox.x);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(sidebarBox.x + sidebarBox.width + 1);
  }
});

test("Calendar conflict resolution banner offers Keep my version and Use server version", async ({ page }) => {
  await page.goto("/calendar/");
  await page.locator(".sc-cal-gate").getByRole("button", { name: "Sign in with FreeIPA" }).click();
  await page.locator("#sc-auth-username").fill("alice");
  await page.locator("#sc-auth-password").fill("softcloud-dev-pass");
  await page.locator(".sc-auth-submit").click();
  await expect(page.locator(".sc-cal-pill", { hasText: "FreeIPA Replica Check" })).toBeVisible();

  // Simulate another device updating evt_seed_1 on the server while our tab holds v1
  await fetch(`${mockUrl}/__test__/inject-server-update`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId: "evt_seed_1", title: "Server Updated Replica Check" }),
  });

  await page.locator(".sc-cal-pill", { hasText: "FreeIPA Replica Check" }).click();
  const details = page.locator(".sc-cal-details");
  await expect(details).toBeVisible();
  await expect(details.locator(".sc-cal-details__title")).toHaveText("FreeIPA Replica Check");
  await details.getByRole("button", { name: "Edit" }).click();
  await page.locator("#sc-cal-f-title").fill("Local Replica Check Edit");
  await page.getByRole("button", { name: "Save event" }).click();

  await expect(page.locator(".sc-cal-banner", { hasText: "Sync conflict" })).toBeVisible();
  await page.getByRole("button", { name: "Use server version" }).click();
  await expect(page.locator(".sc-cal-banner")).toBeHidden();
  await expect(page.locator(".sc-cal-pill", { hasText: "Server Updated Replica Check" })).toBeVisible();
  await expect(details.locator(".sc-cal-details__title")).toHaveText("Server Updated Replica Check");

  // Escape closes the event details panel
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
});
