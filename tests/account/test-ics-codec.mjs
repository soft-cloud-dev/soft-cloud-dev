import test from "node:test";
import assert from "node:assert/strict";
import {
  escapeIcsText,
  foldIcsLine,
  parseIcsToEvents,
  serializeEventsToIcs,
  unfoldIcsLines,
} from "../../widgets/ics-codec.mjs";

test("ICS escape and fold/unfold preserve long UTF-8 lines", () => {
  const raw = "Line 1, with comma; and backslash \\ and\nnewline";
  assert.equal(escapeIcsText(raw), "Line 1\\, with comma\\; and backslash \\\\ and\\nnewline");

  const longLine = `SUMMARY:${"ąęćłńóśźż".repeat(12)}`;
  const folded = foldIcsLine(longLine);
  assert.ok(folded.includes("\r\n "));
  assert.deepEqual(unfoldIcsLines(folded), [longLine]);
});

test("ICS serialize -> parse round-trip preserves timed and all-day events", () => {
  const input = [
    {
      id: "evt_timed",
      uid: "evt_timed@my.softcloud.dev",
      title: "Cert Rotation, Phase; 1",
      description: "Step 1\nStep 2",
      location: "Rack 4, Lab",
      allDay: false,
      start: "2026-12-23T13:00:00Z",
      end: "2026-12-23T14:30:00Z",
      timeZone: "Europe/Warsaw",
      category: "ops",
      version: 2,
      updatedAt: "2026-12-23T01:00:00Z",
    },
    {
      id: "evt_allday",
      uid: "evt_allday@my.softcloud.dev",
      title: "Maintenance Window",
      description: "",
      location: "",
      allDay: true,
      start: "2026-12-25",
      end: "2026-12-26",
      timeZone: "UTC",
      category: "work",
      version: 1,
      updatedAt: "2026-12-23T01:00:00Z",
    },
  ];

  const ics = serializeEventsToIcs(input, { calendarName: "Alice Calendar" });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("X-WR-CALNAME:Alice Calendar\r\n"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261225\r\n"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20261226\r\n"));

  const parsed = parseIcsToEvents(ics, "UTC");
  assert.equal(parsed.length, 2);
  const timed = parsed.find((e) => e.uid === "evt_timed@my.softcloud.dev");
  assert.equal(timed.title, "Cert Rotation, Phase; 1");
  assert.equal(timed.description, "Step 1\nStep 2");
  assert.equal(timed.location, "Rack 4, Lab");
  assert.equal(timed.allDay, false);
  assert.equal(timed.start, "2026-12-23T13:00:00Z");
  assert.equal(timed.end, "2026-12-23T14:30:00Z");
  assert.equal(timed.timeZone, "Europe/Warsaw");
  assert.equal(timed.category, "ops");

  const allDay = parsed.find((e) => e.uid === "evt_allday@my.softcloud.dev");
  assert.equal(allDay.allDay, true);
  assert.equal(allDay.start, "2026-12-25");
  assert.equal(allDay.end, "2026-12-26");
});
