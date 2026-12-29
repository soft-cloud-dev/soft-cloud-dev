/**
 * SoftCloud Calendar Timezone & Grid Utilities
 *
 * Uses native Temporal.ZonedDateTime / Temporal.PlainDate when available
 * (Chrome 144+, Edge 144+, Firefox 139+), with a self-hosted Intl.DateTimeFormat
 * fallback for Safari and older engines — zero external CDN dependencies.
 */

export const FALLBACK_TIMEZONES = Object.freeze([
  "UTC",
  "Europe/Warsaw",
  "Europe/Berlin",
  "Europe/Paris",
  "Europe/Madrid",
  "Europe/London",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
]);

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;

export function hasNativeTemporal() {
  return (
    typeof globalThis.Temporal !== "undefined" &&
    typeof globalThis.Temporal.ZonedDateTime === "function" &&
    typeof globalThis.Temporal.PlainDate === "function"
  );
}

/**
 * Return the user's current IANA timezone, falling back to "UTC".
 * @returns {string}
 */
export function getLocalTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && isValidTimeZone(tz)) return tz;
  } catch {
    // Fallback below
  }
  return "UTC";
}

/**
 * Check if a string is a recognized IANA timezone identifier.
 * @param {string} tz
 * @returns {boolean}
 */
export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Return sorted list of supported IANA timezones, always containing the current zone and UTC.
 * @param {string} [ensureTz]
 * @returns {string[]}
 */
export function listTimeZones(ensureTz = "") {
  let zones = [];
  if (typeof Intl.supportedValuesOf === "function") {
    try {
      zones = Intl.supportedValuesOf("timeZone");
    } catch {
      zones = [];
    }
  }
  const base = zones.length ? zones : [...FALLBACK_TIMEZONES];
  const set = new Set(base);
  set.add("UTC");
  const local = getLocalTimeZone();
  if (local) set.add(local);
  if (ensureTz && isValidTimeZone(ensureTz)) set.add(ensureTz);
  return Array.from(set).sort();
}

function pad2(n) {
  return String(Math.trunc(n)).padStart(2, "0");
}

/**
 * Parse a YYYY-MM-DD date string into { year, month, day } or null.
 * @param {string} dateStr
 */
export function parseDateParts(dateStr) {
  const m = ISO_DATE_RE.exec(String(dateStr || "").trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Format { year, month, day } as YYYY-MM-DD.
 */
export function formatDateKey(year, month, day) {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Return today's YYYY-MM-DD key in the specified IANA timezone.
 * @param {string} [timeZone]
 * @param {Date} [now]
 */
export function getTodayKey(timeZone = getLocalTimeZone(), now = new Date()) {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const parts = getZonedParts(now, tz);
  return formatDateKey(parts.year, parts.month, parts.day);
}

/**
 * Return calendar date/time parts of a JS Date instant in a given IANA timezone.
 * @param {Date|number|string} instant
 * @param {string} timeZone
 */
export function getZonedParts(instant, timeZone = getLocalTimeZone()) {
  const date = instant instanceof Date ? instant : new Date(instant);
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const map = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  // Guard against engines returning hour 24 at midnight.
  const hour = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Compute timezone offset in minutes (UTC+01:00 -> +60) for a given instant in timeZone.
 * @param {Date|number} instant
 * @param {string} timeZone
 * @returns {number}
 */
export function getTimeZoneOffsetMinutes(instant, timeZone) {
  const date = instant instanceof Date ? instant : new Date(instant);
  const parts = getZonedParts(date, timeZone);
  const asUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const roundedMs = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtcMs - roundedMs) / 60_000);
}

/**
 * Format an offset in minutes as "+01:00" or "-05:00".
 * @param {number} offsetMinutes
 */
export function formatOffset(offsetMinutes) {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(Math.round(offsetMinutes));
  return `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

/**
 * Detect whether a local wall-clock date+time in an IANA timezone falls in a DST
 * transition gap (non-existent spring-forward hour) or overlap (repeated fall-back hour).
 * Uses Temporal.ZonedDateTime.from(..., { disambiguation: 'reject' }) when available.
 * @param {string} dateStr YYYY-MM-DD
 * @param {string} timeStr HH:MM
 * @param {string} timeZone IANA timezone
 * @returns {{ hasConflict: boolean, kind: "gap"|"overlap"|null, resolvedIso: string|null }}
 */
export function detectDstTransition(dateStr, timeStr, timeZone) {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const dp = parseDateParts(dateStr);
  const tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeStr || "").trim());
  if (!dp || !tm) {
    return { hasConflict: false, kind: null, resolvedIso: null };
  }
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  const second = Number(tm[3] || 0);

  if (hasNativeTemporal()) {
    const input = `${formatDateKey(dp.year, dp.month, dp.day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}[${tz}]`;
    let hasConflict = false;
    let kind = null;
    try {
      globalThis.Temporal.ZonedDateTime.from(input, { disambiguation: "reject" });
    } catch (err) {
      if (err instanceof RangeError) {
        hasConflict = true;
        const earlier = globalThis.Temporal.ZonedDateTime.from(input, { disambiguation: "earlier" });
        const later = globalThis.Temporal.ZonedDateTime.from(input, { disambiguation: "later" });
        kind = earlier.epochMilliseconds !== later.epochMilliseconds ? "overlap" : "gap";
      }
    }
    const resolved = globalThis.Temporal.ZonedDateTime.from(input, { disambiguation: "compatible" });
    return {
      hasConflict,
      kind,
      resolvedIso: resolved.toString({ timeZoneName: "never" }),
    };
  }

  // Fallback for Safari / Node without Temporal: probe UTC offsets around the wall time.
  const naiveUtcMs = Date.UTC(dp.year, dp.month - 1, dp.day, hour, minute, second);
  const beforeOffset = getTimeZoneOffsetMinutes(naiveUtcMs - 3_600_000 * 6, tz);
  const afterOffset = getTimeZoneOffsetMinutes(naiveUtcMs + 3_600_000 * 6, tz);

  const candBefore = naiveUtcMs - beforeOffset * 60_000;
  const candAfter = naiveUtcMs - afterOffset * 60_000;
  const matchParts = (ms) => {
    const p = getZonedParts(ms, tz);
    return (
      p.year === dp.year &&
      p.month === dp.month &&
      p.day === dp.day &&
      p.hour === hour &&
      p.minute === minute
    );
  };

  const beforeMatches = matchParts(candBefore);
  const afterMatches = matchParts(candAfter);

  if (beforeOffset !== afterOffset && beforeMatches && afterMatches && candBefore !== candAfter) {
    return {
      hasConflict: true,
      kind: "overlap",
      resolvedIso: `${formatDateKey(dp.year, dp.month, dp.day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${formatOffset(beforeOffset)}`,
    };
  }
  if (!beforeMatches && !afterMatches) {
    const resolvedParts = getZonedParts(candBefore, tz);
    const resolvedOff = getTimeZoneOffsetMinutes(candBefore, tz);
    return {
      hasConflict: true,
      kind: "gap",
      resolvedIso: `${formatDateKey(resolvedParts.year, resolvedParts.month, resolvedParts.day)}T${pad2(resolvedParts.hour)}:${pad2(resolvedParts.minute)}:${pad2(resolvedParts.second)}${formatOffset(resolvedOff)}`,
    };
  }

  const chosenOffset = beforeMatches ? beforeOffset : afterOffset;
  return {
    hasConflict: false,
    kind: null,
    resolvedIso: `${formatDateKey(dp.year, dp.month, dp.day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${formatOffset(chosenOffset)}`,
  };
}

/**
 * Build an ISO 8601 timestamp with explicit numeric offset from local date, time, and IANA zone.
 * Uses Temporal compatible disambiguation when available.
 */
export function zonedDateTimeToIso(dateStr, timeStr, timeZone) {
  const result = detectDstTransition(dateStr, timeStr, timeZone);
  if (result.resolvedIso) return result.resolvedIso;
  const dp = parseDateParts(dateStr);
  if (!dp) throw new RangeError(`Invalid date: ${dateStr}`);
  const tm = /^(\d{2}):(\d{2})/.exec(String(timeStr || "00:00"));
  const hh = tm ? tm[1] : "00";
  const mm = tm ? tm[2] : "00";
  return `${formatDateKey(dp.year, dp.month, dp.day)}T${hh}:${mm}:00Z`;
}

/**
 * Extract YYYY-MM-DD and HH:MM in targetTimeZone for an event boundary.
 */
export function eventBoundaryToZonedInput(isoStr, allDay, targetTimeZone) {
  if (allDay) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(isoStr || ""));
    return { date: m ? m[1] : getTodayKey(targetTimeZone), time: "00:00" };
  }
  const dateObj = new Date(isoStr);
  if (Number.isNaN(dateObj.getTime())) {
    const localMatch = ISO_DATETIME_LOCAL_RE.exec(String(isoStr || ""));
    if (localMatch) {
      return {
        date: `${localMatch[1]}-${localMatch[2]}-${localMatch[3]}`,
        time: `${localMatch[4]}:${localMatch[5]}`,
      };
    }
    return { date: getTodayKey(targetTimeZone), time: "09:00" };
  }
  const p = getZonedParts(dateObj, targetTimeZone);
  return {
    date: formatDateKey(p.year, p.month, p.day),
    time: `${pad2(p.hour)}:${pad2(p.minute)}`,
  };
}

/**
 * Add days to a YYYY-MM-DD key using pure calendar arithmetic (DST-safe).
 * @param {string} dateKey
 * @param {number} days
 * @returns {string}
 */
export function addDaysToKey(dateKey, days) {
  const dp = parseDateParts(dateKey);
  if (!dp) throw new RangeError(`Invalid date key: ${dateKey}`);
  if (hasNativeTemporal()) {
    const pd = globalThis.Temporal.PlainDate.from({ year: dp.year, month: dp.month, day: dp.day });
    return pd.add({ days }).toString();
  }
  const d = new Date(Date.UTC(dp.year, dp.month - 1, dp.day + days));
  return formatDateKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Add months to a YYYY-MM-DD key, clamping day to end of target month.
 */
export function addMonthsToKey(dateKey, months) {
  const dp = parseDateParts(dateKey);
  if (!dp) throw new RangeError(`Invalid date key: ${dateKey}`);
  if (hasNativeTemporal()) {
    const pd = globalThis.Temporal.PlainDate.from({ year: dp.year, month: dp.month, day: dp.day });
    return pd.add({ months }).toString();
  }
  const target = new Date(Date.UTC(dp.year, dp.month - 1 + months, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth() + 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return formatDateKey(targetYear, targetMonth, Math.min(dp.day, maxDay));
}

/**
 * Return weekday index 0 (Sunday) .. 6 (Saturday) for a YYYY-MM-DD key.
 */
export function getDayOfWeek(dateKey) {
  const dp = parseDateParts(dateKey);
  if (!dp) throw new RangeError(`Invalid date key: ${dateKey}`);
  return new Date(Date.UTC(dp.year, dp.month - 1, dp.day)).getUTCDay();
}

/**
 * Build a Month calendar grid (35 or 42 cells) for (year, month 1-12).
 * @param {number} year
 * @param {number} month 1..12
 * @param {number} [weekStartsOn] 0=Sunday, 1=Monday (default 1)
 */
export function buildMonthGrid(year, month, weekStartsOn = 1) {
  const firstKey = formatDateKey(year, month, 1);
  const firstDow = getDayOfWeek(firstKey);
  const leading = (firstDow - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totalCells = leading + daysInMonth > 35 ? 42 : 35;
  const startKey = addDaysToKey(firstKey, -leading);
  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dateKey = addDaysToKey(startKey, i);
    const parts = parseDateParts(dateKey);
    cells.push({
      dateKey,
      day: parts.day,
      month: parts.month,
      year: parts.year,
      inCurrentMonth: parts.month === month && parts.year === year,
    });
  }
  return cells;
}

/**
 * Build the 7 YYYY-MM-DD day keys for the week containing anchorDateKey.
 * @param {string} anchorDateKey
 * @param {number} [weekStartsOn] 0=Sunday, 1=Monday (default 1)
 */
export function buildWeekDays(anchorDateKey, weekStartsOn = 1) {
  const dow = getDayOfWeek(anchorDateKey);
  const offset = (dow - weekStartsOn + 7) % 7;
  const startKey = addDaysToKey(anchorDateKey, -offset);
  return Array.from({ length: 7 }, (_, i) => addDaysToKey(startKey, i));
}

/**
 * Check if a CalendarEvent occurs on a given YYYY-MM-DD day key (in targetTimeZone).
 * Supports both single-day and multi-day timed or all-day events.
 */
export function eventOccursOnDay(event, dayKey, targetTimeZone = getLocalTimeZone()) {
  if (!event || !dayKey) return false;
  if (event.allDay) {
    const startKey = String(event.start || "").slice(0, 10);
    const endRaw = String(event.end || startKey).slice(0, 10);
    // RFC 5545 all-day DTEND is exclusive when end > start.
    const endInclusive = endRaw > startKey ? addDaysToKey(endRaw, -1) : startKey;
    return dayKey >= startKey && dayKey <= endInclusive;
  }
  const startMs = Date.parse(event.start);
  const endMs = Date.parse(event.end || event.start);
  if (Number.isNaN(startMs)) return false;

  const dayStartMs = Date.parse(zonedDateTimeToIso(dayKey, "00:00", targetTimeZone));
  const nextDayKey = addDaysToKey(dayKey, 1);
  const dayEndMs = Date.parse(zonedDateTimeToIso(nextDayKey, "00:00", targetTimeZone));

  if (endMs <= startMs) {
    return startMs >= dayStartMs && startMs < dayEndMs;
  }
  return startMs < dayEndMs && endMs > dayStartMs;
}

/**
 * Format a compact UTC offset label for a timezone (e.g. "UTC", "UTC+01:00", "UTC-05:00").
 * @param {string} timeZone
 * @param {Date|number} [instant]
 * @returns {string}
 */
export function formatTimeZoneOffsetLabel(timeZone = getLocalTimeZone(), instant = new Date()) {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  if (tz === "UTC" || tz === "Etc/UTC") return "UTC";
  const offsetMin = getTimeZoneOffsetMinutes(instant, tz);
  if (offsetMin === 0) return "UTC";
  return `UTC${formatOffset(offsetMin)}`;
}

/**
 * Format a localized time label (e.g. "14:00" or "2:00 PM").
 * @param {string|number|Date} isoStr
 * @param {string} [timeZone]
 * @param {string} [locale]
 * @param {"auto"|"24h"|"12h"} [hourFormat]
 */
export function formatTimeLabel(isoStr, timeZone = getLocalTimeZone(), locale = "en", hourFormat = "auto") {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return "";
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const opts = {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
  };
  if (hourFormat === "24h") {
    opts.hourCycle = "h23";
  } else if (hourFormat === "12h") {
    opts.hour = "numeric";
    opts.hour12 = true;
  }
  return new Intl.DateTimeFormat(locale, opts).format(date);
}

/**
 * Format a localized month/year title from a YYYY-MM-DD key.
 */
export function formatMonthHeading(dateKey, locale = "en") {
  const dp = parseDateParts(dateKey);
  if (!dp) return dateKey;
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(dp.year, dp.month - 1, 15)));
}

/**
 * Format a localized full date label from a YYYY-MM-DD key.
 */
export function formatFullDateHeading(dateKey, locale = "en") {
  const dp = parseDateParts(dateKey);
  if (!dp) return dateKey;
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(dp.year, dp.month - 1, dp.day, 12)));
}

/**
 * Format a localized short weekday header (Mon, Tue, ...).
 */
export function getWeekdayLabels(locale = "en", weekStartsOn = 1) {
  const formatter = new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "short" });
  // 2024-01-07 is a Sunday
  const labels = [];
  for (let i = 0; i < 7; i++) {
    const dow = (weekStartsOn + i) % 7;
    labels.push(formatter.format(new Date(Date.UTC(2024, 0, 7 + dow, 12))));
  }
  return labels;
}

/**
 * Return minutes from midnight (0..1439) for positioning timed events on a day grid.
 */
export function getMinutesFromMidnight(isoStr, timeZone = getLocalTimeZone()) {
  const parts = getZonedParts(isoStr, timeZone);
  return parts.hour * 60 + parts.minute;
}
