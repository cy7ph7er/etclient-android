import type { DayTimetable, TimetablePeriod } from '../types/etlab';

export interface LiveClassState {
  nowPeriod: TimetablePeriod | null;
  nextPeriod: TimetablePeriod | null;
  usesExplicitTimes: boolean;
  todaySchedule: DayTimetable | null;
}

/**
 * Parses "HH:mm" or "9:30 AM" / "14:15:00" into minutes since midnight.
 */
export function parseTimeToMinutes(raw?: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase();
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

export function resolveLiveClasses(
  schedules: DayTimetable[],
  now: Date = new Date()
): LiveClassState {
  const todayIso = formatIsoDateLocal(now);
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

  let today = schedules.find((s) => s.date === todayIso) || null;
  if (!today) {
    today = schedules.find((s) => (s.day || '').trim().toLowerCase() === weekday) || null;
  }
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
    .sort((a, b) => a.hour - b.hour);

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

  // Only show exact NOW/NEXT when real bell timings are provided by the college API.
  // When only period numbers are supplied, show the first/upcoming period labeled honestly without fake times.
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
