import test from "node:test";
import assert from "node:assert/strict";
import {
  addDaysToKey,
  addMonthsToKey,
  buildMonthGrid,
  buildWeekDays,
  detectDstTransition,
  eventOccursOnDay,
  formatTimeLabel,
  formatTimeZoneOffsetLabel,
  getWeekdayLabels,
  zonedDateTimeToIso,
} from "../../widgets/calendar-time.mjs";

test("buildMonthGrid produces 35 or 42 Monday-first cells covering the month", () => {
  const grid = buildMonthGrid(2026, 12, 1);
  assert.ok(grid.length === 35 || grid.length === 42);
  assert.equal(grid.filter((c) => c.inCurrentMonth).length, 31);
  assert.equal(grid[0].dateKey, "2026-11-30");
});

test("buildWeekDays returns 7 consecutive days starting on Monday", () => {
  const week = buildWeekDays("2026-12-23", 1);
  assert.equal(week.length, 7);
  assert.equal(week[0], "2026-12-21");
  assert.equal(week[6], "2026-12-27");
});

test("addDaysToKey and addMonthsToKey handle leap years and month clamping", () => {
  assert.equal(addDaysToKey("2024-02-28", 1), "2024-02-29");
  assert.equal(addMonthsToKey("2026-01-31", 1), "2026-02-28");
});

test("detectDstTransition identifies spring-forward gap and fall-back overlap", () => {
  const gap = detectDstTransition("2025-03-09", "02:30", "America/New_York");
  assert.equal(gap.hasConflict, true);
  assert.equal(gap.kind, "gap");

  const overlap = detectDstTransition("2025-11-02", "01:30", "America/New_York");
  assert.equal(overlap.hasConflict, true);
  assert.equal(overlap.kind, "overlap");

  const normal = detectDstTransition("2025-06-15", "12:00", "Europe/Warsaw");
  assert.equal(normal.hasConflict, false);
  assert.equal(normal.kind, null);
});

test("eventOccursOnDay matches all-day exclusive ends and timed timezone spans", () => {
  const allDayEvt = { allDay: true, start: "2026-12-25", end: "2026-12-27" };
  assert.equal(eventOccursOnDay(allDayEvt, "2026-12-25", "UTC"), true);
  assert.equal(eventOccursOnDay(allDayEvt, "2026-12-26", "UTC"), true);
  assert.equal(eventOccursOnDay(allDayEvt, "2026-12-27", "UTC"), false);

  const iso = zonedDateTimeToIso("2026-12-23", "23:30", "UTC");
  const lateEvt = { allDay: false, start: iso, end: "2026-12-24T00:30:00Z" };
  assert.equal(eventOccursOnDay(lateEvt, "2026-12-23", "UTC"), true);
  assert.equal(eventOccursOnDay(lateEvt, "2026-12-24", "UTC"), true);
  assert.equal(eventOccursOnDay(lateEvt, "2026-12-24", "Europe/Warsaw"), true);
});

test("getWeekdayLabels returns 7 localized weekday labels", () => {
  const labels = getWeekdayLabels("en", 1);
  assert.equal(labels.length, 7);
  assert.equal(labels[0], "Mon");
});

test("CAL-004: rendered keys include spillover cells and respect exclusive boundaries", () => {
  const keys = buildMonthGrid(2026, 11, 1).map(cell => cell.dateKey);
  assert.equal(keys[0], "2026-10-26");
  assert.equal(addDaysToKey(keys.at(-1), 1), "2026-12-07");
  assert.equal(buildMonthGrid(2026, 12, 1).length, 35);
  const intersects = event => keys.some(key => eventOccursOnDay(event, key, "Europe/Warsaw"));
  for (const start of ["2026-10-29", "2026-12-03"]) {
    assert.ok(intersects({ allDay: true, start, end: addDaysToKey(start, 1) }));
  }
  assert.ok(!intersects({ allDay: true, start: "2026-10-25", end: keys[0] }));
  const first = "2026-10-25T23:00:00Z";
  const end = "2026-12-06T23:00:00Z";
  assert.ok(!intersects({ start: "2026-10-25T00:00:00Z", end: first }));
  assert.ok(intersects({ start: first, end: first }));
  assert.ok(!intersects({ start: end, end }));
  assert.ok(!intersects({ start: end, end: "2026-12-07T04:00:00Z" }));
  assert.ok(intersects({ start: "2026-10-24T00:00:00Z", end: "2026-10-26T01:00:00Z" }));
});

test("formatTimeZoneOffsetLabel and formatTimeLabel support explicit 24h and 12h formats", () => {
  const winter = new Date("2026-01-15T22:57:00Z");
  assert.equal(formatTimeZoneOffsetLabel("UTC", winter), "UTC");
  assert.equal(formatTimeZoneOffsetLabel("Europe/Warsaw", winter), "UTC+01:00");
  assert.equal(formatTimeZoneOffsetLabel("America/New_York", winter), "UTC-05:00");

  assert.equal(formatTimeLabel(winter, "UTC", "en", "24h"), "22:57");
  assert.equal(formatTimeLabel(winter, "Europe/Warsaw", "en", "24h"), "23:57");
  assert.match(formatTimeLabel(winter, "UTC", "en", "12h"), /10:57\s*PM/i);
  assert.match(formatTimeLabel(winter, "Europe/Warsaw", "en", "12h"), /11:57\s*PM/i);
});
