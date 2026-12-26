import type { DayTimetable, TimetablePeriod } from '../types/etlab';

export interface LiveClassState {
  nowPeriod: TimetablePeriod | null;
  nextPeriod: TimetablePeriod | null;
  usesExplicitTimes: boolean;
  todaySchedule: DayTimetable | null;
}

const INVALID_TIME_RE = /^(n\/?a|null|undefined|none|-+|--:--|00:00(?::00)?)$/i;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Strips placeholder time strings like "N/A", "null", "-", "00:00".
 */
export function cleanTimeLabel(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed || INVALID_TIME_RE.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Formats "YYYY-MM-DD" into short Indian format ("14 Dec").
 */
export function formatShortIndianDate(iso?: string | null): string {
  if (!iso) return '';
  const m = String(iso).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return '';
  return `${day} ${MONTHS_SHORT[monthIdx]}`;
}

export function formatWeekdayShort(day?: string, iso?: string): string {
  const clean = (day || '').trim();
  if (clean) return clean.slice(0, 3);
  if (iso) {
    const m = iso.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
      const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (!Number.isNaN(dt.getTime())) {
        return dt.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 3);
      }
    }
  }
  return 'Day';
}

/**
 * Parses "HH:mm" or "9:30 AM" / "14:15:00" into minutes since midnight.
 */
export function parseTimeToMinutes(raw?: string | null): number | null {
  const cleaned = cleanTimeLabel(raw);
  if (!cleaned) return null;
  const s = cleaned.toUpperCase();
  const match12 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    if (match12[3] === 'PM' && h < 12) h += 12;
    if (match12[3] === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const match24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h < 24 && m >= 0 && m < 60) return h * 60 + m;
  }
  return null;
}

export function formatMinutes12h(mins: number): string {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatYearMonth(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Picks today's exact schedule if present; otherwise prefers the latest entry
 * matching today's weekday, or Monday if today is Sunday and no Sunday exists.
 */
export function pickDefaultDayIndex(schedules: DayTimetable[], now: Date = new Date()): number {
  if (schedules.length === 0) return 0;
  const todayIso = formatIsoDateLocal(now);
  const exactIdx = schedules.findIndex((s) => s.date === todayIso);
  if (exactIdx >= 0) return exactIdx;

  const weekdayShort = now.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
  const matches: number[] = [];
  schedules.forEach((s, idx) => {
    const label = formatWeekdayShort(s.day, s.date).toLowerCase();
    if (label === weekdayShort) matches.push(idx);
  });
  if (matches.length > 0) return matches[matches.length - 1];

  const monIdx = schedules.findIndex(
    (s) => formatWeekdayShort(s.day, s.date).toLowerCase() === 'mon'
  );
  return monIdx >= 0 ? monIdx : 0;
}

export interface SortedPeriodSlot {
  hour: number;
  period: TimetablePeriod | null; // null represents a missing gap hour (Free / No Class)
}

/**
 * Sorts periods numerically by hour and inserts compact Free/No Class placeholders
 * for any skipped intermediate hours (e.g. H4 when API returns H1, H2, H3, H5).
 */
export function buildSortedPeriodsWithFreeSlots(periods: TimetablePeriod[]): SortedPeriodSlot[] {
  const byHour = new Map<number, TimetablePeriod>();
  for (const p of periods) {
    const h = Number(p.hour);
    if (Number.isFinite(h) && h > 0) {
      byHour.set(h, p);
    }
  }
  const hours = Array.from(byHour.keys()).sort((a, b) => a - b);
  if (hours.length === 0) return [];
  const minH = hours[0];
  const maxH = hours[hours.length - 1];
  const slots: SortedPeriodSlot[] = [];
  for (let h = minH; h <= maxH; h++) {
    slots.push({ hour: h, period: byHour.get(h) || null });
  }
  return slots;
}

export function resolveLiveClasses(
  schedules: DayTimetable[],
  now: Date = new Date()
): LiveClassState {
  if (schedules.length === 0) {
    return { nowPeriod: null, nextPeriod: null, usesExplicitTimes: false, todaySchedule: null };
  }
  const idx = pickDefaultDayIndex(schedules, now);
  const today = schedules[idx] || null;
  if (!today || today.allHoursSuspended || today.periods.length === 0) {
    return {
      nowPeriod: null,
      nextPeriod: null,
      usesExplicitTimes: false,
      todaySchedule: today,
    };
  }

  const ordered = [...today.periods]
    .filter((p) => !p.suspended && p.subject && p.subject.trim() !== '')
    .sort((a, b) => Number(a.hour) - Number(b.hour));

  if (ordered.length === 0) {
    return {
      nowPeriod: null,
      nextPeriod: null,
      usesExplicitTimes: false,
      todaySchedule: today,
    };
  }

  const currentMins = now.getHours() * 60 + now.getMinutes();
  const timedEntries = ordered
    .map((period) => ({
      period,
      start: parseTimeToMinutes(period.startTime),
      end: parseTimeToMinutes(period.endTime),
    }))
    .filter((e) => e.start !== null && e.end !== null) as Array<{
    period: TimetablePeriod;
    start: number;
    end: number;
  }>;

  if (timedEntries.length > 0) {
    const active = timedEntries.find((e) => currentMins >= e.start && currentMins < e.end) || null;
    const upcoming = timedEntries.find((e) => e.start > currentMins) || null;
    return {
      nowPeriod: active?.period || null,
      nextPeriod: upcoming?.period || null,
      usesExplicitTimes: true,
      todaySchedule: today,
    };
  }

  return {
    nowPeriod: null,
    nextPeriod: ordered[0] || null,
    usesExplicitTimes: false,
    todaySchedule: today,
  };
}

export function isSubstitutionPeriod(period: TimetablePeriod): boolean {
  const c = (period.change || '').toLowerCase();
  return c.includes('sub') || c.includes('special') || Boolean(period.inPlaceOf) || Boolean(period.regularSubject);
}
