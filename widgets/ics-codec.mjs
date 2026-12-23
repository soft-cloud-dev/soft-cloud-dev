/**
 * Pure-JS RFC 5545 iCalendar (.ics) Serializer & Parser
 *
 * Handles VCALENDAR/VEVENT export and import with proper CRLF endings,
 * text escaping, 75-octet line folding, all-day DATE boundaries, and
 * TZID / UTC timestamp preservation. Zero external dependencies.
 */

import { addDaysToKey, formatDateKey, getLocalTimeZone, isValidTimeZone, zonedDateTimeToIso } from "./calendar-time.mjs";

const MAX_ICS_BYTES = 5 * 1024 * 1024;
const MAX_ICS_EVENTS = 2_000;

/**
 * Escape RFC 5545 TEXT property value.
 * @param {string} value
 */
export function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Unescape RFC 5545 TEXT property value.
 * @param {string} value
 */
export function unescapeIcsText(value) {
  return String(value ?? "").replace(/\\([nN;,\\])/g, (_m, ch) => {
    if (ch === "n" || ch === "N") return "\n";
    return ch;
  });
}

const utf8Encoder = new TextEncoder();

/**
 * Fold a single RFC 5545 content line to at most 75 UTF-8 octets per line.
 * @param {string} line
 * @returns {string}
 */
export function foldIcsLine(line) {
  const maxBytes = 75;
  if (utf8Encoder.encode(line).length <= maxBytes) return line;
  const parts = [];
  let current = "";
  let currentBytes = 0;
  let limit = maxBytes;
  for (const ch of line) {
    const chBytes = utf8Encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = maxBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) parts.push(current);
  return parts.join("\r\n");
}

/**
 * Unfold RFC 5545 continuation lines (CRLF + SP/HTAB).
 * @param {string} text
 * @returns {string[]}
 */
export function unfoldIcsLines(text) {
  const normalized = String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");
  const unfolded = [];
  for (const line of rawLines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else if (line.length > 0) {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function formatUtcStamp(isoOrDate) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return formatUtcStamp(new Date());
  const y = String(d.getUTCFullYear()).padStart(4, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}

function formatDateCompact(dateKey) {
  return String(dateKey || "").slice(0, 10).replace(/-/g, "");
}

function parseIcsDateValue(rawVal, params = {}, defaultTimeZone = getLocalTimeZone()) {
  const val = String(rawVal || "").trim();
  const isDateOnly = params.VALUE === "DATE" || /^\d{8}$/.test(val);
  if (isDateOnly) {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
    if (!m) return null;
    return { allDay: true, iso: formatDateKey(Number(m[1]), Number(m[2]), Number(m[3])) };
  }
  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(val);
  if (!dtMatch) return null;
  const dateKey = formatDateKey(Number(dtMatch[1]), Number(dtMatch[2]), Number(dtMatch[3]));
  const hh = dtMatch[4];
  const mm = dtMatch[5];
  const ss = dtMatch[6] || "00";
  if (dtMatch[7] === "Z") {
    return { allDay: false, iso: `${dateKey}T${hh}:${mm}:${ss}Z`, timeZone: "UTC" };
  }
  const tz = params.TZID && isValidTimeZone(params.TZID) ? params.TZID : defaultTimeZone;
  return {
    allDay: false,
    iso: zonedDateTimeToIso(dateKey, `${hh}:${mm}`, tz),
    timeZone: tz,
  };
}

function parsePropertyLine(line) {
  const colonIdx = line.indexOf(":");
  if (colonIdx === -1) return null;
  const head = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);
  const tokens = head.split(";");
  const name = tokens[0].trim().toUpperCase();
  const params = {};
  for (let i = 1; i < tokens.length; i++) {
    const eq = tokens[i].indexOf("=");
    if (eq === -1) continue;
    const key = tokens[i].slice(0, eq).trim().toUpperCase();
    const rawParamVal = tokens[i].slice(eq + 1).trim().replace(/^"|"$/g, "");
    params[key] = rawParamVal;
  }
  return { name, params, value };
}

/**
 * Serialize an array of canonical CalendarEvent objects into an RFC 5545 .ics string.
 * @param {Array<object>} events
 * @param {object} [options]
 * @param {string} [options.calendarName]
 * @param {string} [options.prodId]
 * @returns {string}
 */
export function serializeEventsToIcs(events, options = {}) {
  const calendarName = String(options.calendarName || "SoftCloud Calendar");
  const prodId = String(options.prodId || "-//SoftCloud//Handbook Calendar 1.0//EN");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${escapeIcsText(prodId)}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  const stampNow = formatUtcStamp(new Date());
  for (const evt of events || []) {
    if (!evt || !evt.title || !evt.start) continue;
    const uid = String(evt.uid || `${evt.id || cryptoRandomId()}@my.softcloud.dev`);
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeIcsText(uid)}`);
    lines.push(`DTSTAMP:${formatUtcStamp(evt.updatedAt || stampNow)}`);
    if (evt.allDay) {
      const startKey = String(evt.start).slice(0, 10);
      let endKey = String(evt.end || startKey).slice(0, 10);
      if (endKey <= startKey) {
        endKey = addDaysToKey(startKey, 1);
      }
      lines.push(`DTSTART;VALUE=DATE:${formatDateCompact(startKey)}`);
      lines.push(`DTEND;VALUE=DATE:${formatDateCompact(endKey)}`);
    } else {
      lines.push(`DTSTART:${formatUtcStamp(evt.start)}`);
      const endVal = evt.end || evt.start;
      lines.push(`DTEND:${formatUtcStamp(endVal)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(evt.title)}`);
    if (evt.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(evt.description)}`);
    }
    if (evt.location) {
      lines.push(`LOCATION:${escapeIcsText(evt.location)}`);
    }
    if (evt.category) {
      lines.push(`CATEGORIES:${escapeIcsText(String(evt.category).toUpperCase())}`);
    }
    if (evt.timeZone) {
      lines.push(`X-SC-TIMEZONE:${escapeIcsText(evt.timeZone)}`);
    }
    if (typeof evt.version === "number") {
      lines.push(`SEQUENCE:${Math.max(0, evt.version - 1)}`);
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

function cryptoRandomId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `evt_${crypto.randomUUID()}`;
  }
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Parse RFC 5545 .ics text into canonical CalendarEvent drafts.
 * Enforces byte size and event count limits to guard against malformed inputs.
 * @param {string} icsText
 * @param {string} [defaultTimeZone]
 * @returns {Array<object>}
 */
export function parseIcsToEvents(icsText, defaultTimeZone = getLocalTimeZone()) {
  if (typeof icsText !== "string") return [];
  if (utf8Encoder.encode(icsText).length > MAX_ICS_BYTES) {
    throw new RangeError("The selected .ics file exceeds the 5 MB limit.");
  }
  const safeDefaultTz = isValidTimeZone(defaultTimeZone) ? defaultTimeZone : "UTC";
  const lines = unfoldIcsLines(icsText);
  const events = [];
  let current = null;

  for (const line of lines) {
    const upper = line.trim().toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (upper === "END:VEVENT") {
      if (current && current.start) {
        const eventId = cryptoRandomId();
        const tz =
          current.customTz && isValidTimeZone(current.customTz)
            ? current.customTz
            : current.start.timeZone || safeDefaultTz;
        const allDay = Boolean(current.start.allDay);
        let endIso = current.end?.iso || null;
        if (!endIso) {
          endIso = allDay
            ? addDaysToKey(current.start.iso, 1)
            : new Date(Date.parse(current.start.iso) + 3_600_000).toISOString();
        }
        events.push({
          id: eventId,
          uid: current.uid || `${eventId}@my.softcloud.dev`,
          title: (current.summary || "Untitled event").slice(0, 200),
          description: (current.description || "").slice(0, 4000),
          location: (current.location || "").slice(0, 400),
          allDay,
          start: current.start.iso,
          end: endIso,
          timeZone: tz,
          category: normalizeCategory(current.category),
          version: 0,
          updatedAt: new Date().toISOString(),
        });
        if (events.length >= MAX_ICS_EVENTS) break;
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const prop = parsePropertyLine(line);
    if (!prop) continue;

    switch (prop.name) {
      case "UID":
        current.uid = unescapeIcsText(prop.value);
        break;
      case "SUMMARY":
        current.summary = unescapeIcsText(prop.value);
        break;
      case "DESCRIPTION":
        current.description = unescapeIcsText(prop.value);
        break;
      case "LOCATION":
        current.location = unescapeIcsText(prop.value);
        break;
      case "CATEGORIES":
        current.category = unescapeIcsText(prop.value).split(",")[0]?.trim();
        break;
      case "X-SC-TIMEZONE":
        current.customTz = unescapeIcsText(prop.value).trim();
        break;
      case "DTSTART":
        current.start = parseIcsDateValue(prop.value, prop.params, safeDefaultTz);
        break;
      case "DTEND":
        current.end = parseIcsDateValue(prop.value, prop.params, safeDefaultTz);
        break;
      default:
        break;
    }
  }
  return events;
}

const VALID_CATEGORIES = new Set(["work", "ops", "meeting", "personal"]);

function normalizeCategory(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  return VALID_CATEGORIES.has(clean) ? clean : "work";
}

/**
 * Trigger a browser download for an .ics file using Blob + object URL (no data: URIs).
 * @param {string} icsContent
 * @param {string} [filename]
 */
export function downloadIcsFile(icsContent, filename = "softcloud-calendar.ics") {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof Blob === "undefined") {
    return false;
  }
  const safeName = String(filename || "softcloud-calendar.ics").replace(/[^a-zA-Z0-9._-]/g, "_");
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName.endsWith(".ics") ? safeName : `${safeName}.ics`;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return true;
}
