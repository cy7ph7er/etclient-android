import type {
  DayTimetable,
  PeriodTimeRange,
  PeriodTimingsConfig,
  TimetablePeriod,
} from '../types/etlab';

export type WeekdayKey = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT';

export type LiveScheduleStatus = 'live' | 'lunch' | 'completed' | 'weekend' | 'none';

export interface WeekdayScheduleEntry {
  key: WeekdayKey;
  label: string;
  shortUpper: WeekdayKey;
  schedule: DayTimetable;
  isExactToday: boolean;
  isTodayWeekday: boolean;
}

export interface WeekdaySchedulesResult {
  entries: WeekdayScheduleEntry[];
  isOutdatedWeek: boolean;
  hasExactToday: boolean;
  hasPeriod7: boolean;
}

export interface LiveClassState {
  status: LiveScheduleStatus;
  statusLabel: string | null;
  isWeekend: boolean;
  isLunchBreak: boolean;
  isCompleted: boolean;
  todayWeekdayKey: WeekdayKey | null;
  defaultDayKey: WeekdayKey;
  nowPeriod: TimetablePeriod | null;
  nextPeriod: TimetablePeriod | null;
  usesExplicitTimes: boolean;
  todaySchedule: DayTimetable | null;
  isOutdatedWeek: boolean;
  entries: WeekdayScheduleEntry[];
  hasPeriod7: boolean;
  /** True on Friday after classes end when no Saturday classes exist */
  upcomingIsMonday: boolean;
}

/**
 * Default College of Engineering Perumon bell timings.
 * Used silently behind the scenes for NOW / NEXT / Lunch / Completed status
 * when the EtLab API does not return bell times.
 */
export const DEFAULT_PERIOD_TIMINGS: PeriodTimingsConfig = {
  periods: {
    1: { start: '09:00', end: '09:55' },
    2: { start: '09:55', end: '10:50' },
    3: { start: '11:05', end: '12:00' },
    4: { start: '13:00', end: '13:55' },
    5: { start: '13:55', end: '14:50' },
    6: { start: '15:00', end: '15:55' },
  },
  lunch: { start: '12:00', end: '13:00' },
  showPeriod7: false,
};

export const DEFAULT_PERIOD_7: PeriodTimeRange = {
  start: '16:00',
  end: '16:55',
};

const WEEKDAY_ORDER: readonly WeekdayKey[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  MON: 'Mon',
  TUE: 'Tue',
  WED: 'Wed',
  THU: 'Thu',
  FRI: 'Fri',
  SAT: 'Sat',
};

const INVALID_TIME_RE = /^(n\/?a|null|undefined|none|-+|--:--|00:00(?::00)?)$/i;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIME_24_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function cloneDefaultTimings(): PeriodTimingsConfig {
  const periods: Record<number, PeriodTimeRange> = {};
  for (const [k, v] of Object.entries(DEFAULT_PERIOD_TIMINGS.periods)) {
    periods[Number(k)] = { start: v.start, end: v.end };
  }
  return {
    periods,
    lunch: { ...DEFAULT_PERIOD_TIMINGS.lunch },
    showPeriod7: false,
  };
}

function isValidTime24(val: unknown): val is string {
  return typeof val === 'string' && TIME_24_RE.test(val.trim());
}

/**
 * Safely validates and merges persisted period timings from localStorage.
 */
export function normalizePeriodTimings(raw?: unknown): PeriodTimingsConfig {
  const fallback = cloneDefaultTimings();
  if (!raw || typeof raw !== 'object') return fallback;

  const src = raw as Partial<PeriodTimingsConfig>;
  const periods: Record<number, PeriodTimeRange> = { ...fallback.periods };

  if (src.periods && typeof src.periods === 'object') {
    for (const [k, range] of Object.entries(src.periods)) {
      const hour = Number(k);
      if (!Number.isInteger(hour) || hour < 1 || hour > 12) continue;
      if (range && typeof range === 'object') {
        const r = range as Partial<PeriodTimeRange>;
        if (isValidTime24(r.start) && isValidTime24(r.end)) {
          const s = parseTimeToMinutes(r.start);
          const e = parseTimeToMinutes(r.end);
          if (s !== null && e !== null && s < e) {
            periods[hour] = { start: r.start.trim(), end: r.end.trim() };
          }
        }
      }
    }
  }

  let lunch = { ...fallback.lunch };
  if (src.lunch && typeof src.lunch === 'object') {
    const l = src.lunch as Partial<PeriodTimeRange>;
    if (isValidTime24(l.start) && isValidTime24(l.end)) {
      const s = parseTimeToMinutes(l.start);
      const e = parseTimeToMinutes(l.end);
      if (s !== null && e !== null && s < e) {
        lunch = { start: l.start.trim(), end: l.end.trim() };
      }
    }
  }

  const showPeriod7 = Boolean(src.showPeriod7 || periods[7]);
  return { periods, lunch, showPeriod7 };
}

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
 * True ONLY when the EtLab API itself returned real, parseable start and end times.
 */
export function hasValidApiTime(period: Pick<TimetablePeriod, 'startTime' | 'endTime'>): boolean {
  const s = cleanTimeLabel(period.startTime);
  const e = cleanTimeLabel(period.endTime);
  if (!s || !e) return false;
  return parseTimeToMinutes(s) !== null && parseTimeToMinutes(e) !== null;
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
  const key = normalizeWeekdayKey(day, iso);
  if (key) return WEEKDAY_LABELS[key];
  const clean = (day || '').trim();
  if (clean) return clean.slice(0, 3);
  return 'Day';
}

export function parseIsoDateLocal(iso?: string | null): Date | null {
  if (!iso) return null;
  const m = String(iso).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(dt.getTime())) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

export function normalizeWeekdayKey(day?: string | null, iso?: string | null): WeekdayKey | null {
  const raw = String(day || '').trim().toLowerCase();
  if (raw.startsWith('mon')) return 'MON';
  if (raw.startsWith('tue')) return 'TUE';
  if (raw.startsWith('wed')) return 'WED';
  if (raw.startsWith('thu')) return 'THU';
  if (raw.startsWith('fri')) return 'FRI';
  if (raw.startsWith('sat')) return 'SAT';
  const dt = parseIsoDateLocal(iso);
  if (!dt) return null;
  const map: Record<number, WeekdayKey> = {
    1: 'MON',
    2: 'TUE',
    3: 'WED',
    4: 'THU',
    5: 'FRI',
    6: 'SAT',
  };
  return map[dt.getDay()] ?? null;
}

export function getTodayWeekdayKey(now: Date = new Date()): WeekdayKey | null {
  const d = now.getDay();
  if (d === 1) return 'MON';
  if (d === 2) return 'TUE';
  if (d === 3) return 'WED';
  if (d === 4) return 'THU';
  if (d === 5) return 'FRI';
  if (d === 6) return 'SAT';
  return null;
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
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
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

function getCurrentWeekBounds(now: Date): { startMs: number; endMs: number } {
  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = dt.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dt);
  mon.setDate(dt.getDate() + diffToMon);
  mon.setHours(0, 0, 0, 0);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  sun.setHours(23, 59, 59, 999);
  return { startMs: mon.getTime(), endMs: sun.getTime() };
}

function hasActivePeriods(day: DayTimetable): boolean {
  return day.periods.some((p) => !p.suspended && Boolean(p.subject?.trim()));
}

/**
 * Deduplicates portal timetable entries into clean weekday tabs (MON–FRI, plus SAT
 * only if EtLab returned Saturday classes). Detects if portal dates are outside the current week.
 */
export function buildWeekdaySchedules(
  schedules: DayTimetable[],
  now: Date = new Date()
): WeekdaySchedulesResult {
  if (schedules.length === 0) {
    return { entries: [], isOutdatedWeek: false, hasExactToday: false, hasPeriod7: false };
  }

  const todayIso = formatIsoDateLocal(now);
  const todayWeekday = getTodayWeekdayKey(now);
  const { startMs, endMs } = getCurrentWeekBounds(now);

  let anyInCurrentWeek = false;
  let hasExactToday = false;
  let hasPeriod7 = false;

  const grouped = new Map<WeekdayKey, DayTimetable[]>();
  for (const sched of schedules) {
    for (const p of sched.periods) {
      if (Number(p.hour) >= 7) hasPeriod7 = true;
    }
    const dt = parseIsoDateLocal(sched.date);
    if (dt && dt.getTime() >= startMs && dt.getTime() <= endMs) {
      anyInCurrentWeek = true;
    }
    if (sched.date === todayIso) {
      hasExactToday = true;
    }
    const wk = normalizeWeekdayKey(sched.day, sched.date);
    if (!wk) continue;
    const list = grouped.get(wk) || [];
    list.push(sched);
    grouped.set(wk, list);
  }

  const pickBest = (candidates: DayTimetable[]): DayTimetable => {
    const exact = candidates.find((c) => c.date === todayIso);
    if (exact) return exact;

    const inWeek = candidates.filter((c) => {
      const dt = parseIsoDateLocal(c.date);
      return dt && dt.getTime() >= startMs && dt.getTime() <= endMs;
    });
    const pool = inWeek.length > 0 ? inWeek : candidates;

    // Prefer entries with actual classes, then latest date
    const sorted = [...pool].sort((a, b) => {
      const aActive = hasActivePeriods(a) ? 1 : 0;
      const bActive = hasActivePeriods(b) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (b.date || '').localeCompare(a.date || '');
    });
    return sorted[0];
  };

  const entries: WeekdayScheduleEntry[] = [];
  for (const wk of WEEKDAY_ORDER) {
    const candidates = grouped.get(wk);
    if (!candidates || candidates.length === 0) continue;
    const chosen = pickBest(candidates);
    // Include SAT ONLY if EtLab returned Saturday classes
    if (wk === 'SAT' && !hasActivePeriods(chosen)) continue;
    entries.push({
      key: wk,
      label: WEEKDAY_LABELS[wk],
      shortUpper: wk,
      schedule: {
        ...chosen,
        periods: [...chosen.periods].sort((a, b) => Number(a.hour) - Number(b.hour)),
      },
      isExactToday: chosen.date === todayIso,
      isTodayWeekday: wk === todayWeekday,
    });
  }

  const hasDatedEntries = schedules.some((s) => Boolean(parseIsoDateLocal(s.date)));
  const isOutdatedWeek = hasDatedEntries && !anyInCurrentWeek;

  return { entries, isOutdatedWeek, hasExactToday, hasPeriod7 };
}

/**
 * Picks today's exact schedule if present; otherwise prefers today's weekday,
 * or Monday on weekends.
 */
export function pickDefaultDayIndex(schedules: DayTimetable[], now: Date = new Date()): number {
  const { entries } = buildWeekdaySchedules(schedules, now);
  if (entries.length === 0) return 0;

  const jsDay = now.getDay();
  if (jsDay === 0 || jsDay === 6) {
    const monIdx = entries.findIndex((e) => e.key === 'MON');
    return monIdx >= 0 ? monIdx : 0;
  }

  const todayKey = getTodayWeekdayKey(now);
  const exactIdx = entries.findIndex((e) => e.isExactToday);
  if (exactIdx >= 0) return exactIdx;

  const wkIdx = entries.findIndex((e) => e.key === todayKey);
  if (wkIdx >= 0) return wkIdx;

  const monIdx = entries.findIndex((e) => e.key === 'MON');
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

function getNextWeekdayWithClasses(
  todayKey: WeekdayKey,
  entries: WeekdayScheduleEntry[]
): { key: WeekdayKey; isMonday: boolean } {
  const idx = WEEKDAY_ORDER.indexOf(todayKey);
  if (idx >= 0) {
    for (let offset = 1; offset <= WEEKDAY_ORDER.length; offset++) {
      const candidate = WEEKDAY_ORDER[(idx + offset) % WEEKDAY_ORDER.length];
      if (entries.some((e) => e.key === candidate)) {
        return { key: candidate, isMonday: candidate === 'MON' && todayKey !== 'MON' };
      }
    }
  }
  return { key: entries[0]?.key || 'MON', isMonday: (entries[0]?.key || 'MON') === 'MON' };
}

/**
 * Computes live class status (Live / Lunch Break / Completed / Weekend),
 * NOW / NEXT period, and default selected weekday tab using:
 * 1) Real API bell timings when provided by EtLab, or
 * 2) User's saved custom Period Timings silently behind the scenes.
 *
 * IMPORTANT: Does NOT inject fallback times onto TimetablePeriod objects so
 * UI cards never print fake or "N/A" time strings.
 */
export function resolveLiveClasses(
  schedules: DayTimetable[],
  customTimings: PeriodTimingsConfig = DEFAULT_PERIOD_TIMINGS,
  now: Date = new Date()
): LiveClassState {
  const built = buildWeekdaySchedules(schedules, now);
  const { entries, isOutdatedWeek, hasPeriod7 } = built;

  const jsDay = now.getDay();
  const isWeekend = jsDay === 0 || jsDay === 6;

  if (entries.length === 0) {
    return {
      status: isWeekend ? 'weekend' : 'none',
      statusLabel: isWeekend ? 'Weekend' : null,
      isWeekend,
      isLunchBreak: false,
      isCompleted: false,
      todayWeekdayKey: null,
      defaultDayKey: 'MON',
      nowPeriod: null,
      nextPeriod: null,
      usesExplicitTimes: false,
      todaySchedule: null,
      isOutdatedWeek,
      entries,
      hasPeriod7,
      upcomingIsMonday: isWeekend,
    };
  }

  // On Saturday or Sunday: show Weekend — Upcoming Monday Schedule & auto-select MON
  if (isWeekend) {
    const monEntry = entries.find((e) => e.key === 'MON') || entries[0];
    return {
      status: 'weekend',
      statusLabel: 'Weekend',
      isWeekend: true,
      isLunchBreak: false,
      isCompleted: false,
      todayWeekdayKey: null,
      defaultDayKey: monEntry.key,
      nowPeriod: null,
      nextPeriod: null,
      usesExplicitTimes: false,
      todaySchedule: monEntry.schedule,
      isOutdatedWeek,
      entries,
      hasPeriod7,
      upcomingIsMonday: true,
    };
  }

  const todayKey = getTodayWeekdayKey(now) || 'MON';
  const todayEntry = entries.find((e) => e.key === todayKey) || null;
  const today = todayEntry?.schedule || null;

  if (!today || today.allHoursSuspended || today.holidayName || !hasActivePeriods(today)) {
    const nextDay = getNextWeekdayWithClasses(todayKey, entries);
    return {
      status: 'completed',
      statusLabel: 'Completed',
      isWeekend: false,
      isLunchBreak: false,
      isCompleted: true,
      todayWeekdayKey: todayKey,
      defaultDayKey: todayEntry ? todayKey : nextDay.key,
      nowPeriod: null,
      nextPeriod: null,
      usesExplicitTimes: false,
      todaySchedule: today,
      isOutdatedWeek,
      entries,
      hasPeriod7,
      upcomingIsMonday: nextDay.isMonday,
    };
  }

  const ordered = [...today.periods]
    .filter((p) => !p.suspended && Boolean(p.subject?.trim()))
    .sort((a, b) => Number(a.hour) - Number(b.hour));

  const usesExplicitTimes = ordered.some((p) => hasValidApiTime(p));
  const currentMins = now.getHours() * 60 + now.getMinutes();

  const resolvedTimes = ordered
    .map((period) => {
      if (hasValidApiTime(period)) {
        const start = parseTimeToMinutes(period.startTime)!;
        const end = parseTimeToMinutes(period.endTime)!;
        return { period, start, end };
      }
      const silent = customTimings.periods[Number(period.hour)];
      if (silent) {
        const start = parseTimeToMinutes(silent.start);
        const end = parseTimeToMinutes(silent.end);
        if (start !== null && end !== null && start < end) {
          return { period, start, end };
        }
      }
      return null;
    })
    .filter((e): e is { period: TimetablePeriod; start: number; end: number } => e !== null)
    .sort((a, b) => a.start - b.start || Number(a.period.hour) - Number(b.period.hour));

  if (resolvedTimes.length === 0) {
    return {
      status: 'live',
      statusLabel: 'Live',
      isWeekend: false,
      isLunchBreak: false,
      isCompleted: false,
      todayWeekdayKey: todayKey,
      defaultDayKey: todayKey,
      nowPeriod: null,
      nextPeriod: null,
      usesExplicitTimes: false,
      todaySchedule: today,
      isOutdatedWeek,
      entries,
      hasPeriod7,
      upcomingIsMonday: false,
    };
  }

  const active =
    resolvedTimes.find((e) => currentMins >= e.start && currentMins < e.end) || null;
  const upcoming = resolvedTimes.find((e) => e.start > currentMins) || null;
  const lastEnd = Math.max(...resolvedTimes.map((e) => e.end));

  const lunchStart = parseTimeToMinutes(customTimings.lunch.start);
  const lunchEnd = parseTimeToMinutes(customTimings.lunch.end);
  const inLunchWindow =
    !active &&
    lunchStart !== null &&
    lunchEnd !== null &&
    lunchStart < lunchEnd &&
    currentMins >= lunchStart &&
    currentMins < lunchEnd;

  const isCompleted = !active && !upcoming && !inLunchWindow && currentMins >= lastEnd;
  const nextDay = isCompleted
    ? getNextWeekdayWithClasses(todayKey, entries)
    : { key: todayKey, isMonday: false };

  let status: LiveScheduleStatus = 'live';
  let statusLabel = 'Live';
  if (inLunchWindow) {
    status = 'lunch';
    statusLabel = 'Lunch Break';
  } else if (isCompleted) {
    status = 'completed';
    statusLabel = 'Completed';
  }

  return {
    status,
    statusLabel,
    isWeekend: false,
    isLunchBreak: inLunchWindow,
    isCompleted,
    todayWeekdayKey: todayKey,
    defaultDayKey: isCompleted ? nextDay.key : todayKey,
    nowPeriod: active?.period || null,
    nextPeriod: isCompleted ? null : upcoming?.period || null,
    usesExplicitTimes,
    todaySchedule: today,
    isOutdatedWeek,
    entries,
    hasPeriod7,
    upcomingIsMonday: isCompleted && nextDay.isMonday,
  };
}

export function isSubstitutionPeriod(period: TimetablePeriod): boolean {
  const c = (period.change || '').toLowerCase();
  return (
    c.includes('sub') ||
    c.includes('special') ||
    Boolean(period.inPlaceOf) ||
    Boolean(period.regularSubject)
  );
}
