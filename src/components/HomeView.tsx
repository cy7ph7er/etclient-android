import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  BookOpen,
  CalendarRange,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  Library,
  Settings2,
  Sparkles,
} from 'lucide-react';
import { GlassCard, type CardTone } from './GlassCard';
import { ProgressRing } from './ProgressRing';
import { calculateTargetStatus } from '../utils/attendance';
import { firstName, formatRelativeTime, greetingForHour } from '../utils/format';
import {
  buildSortedPeriodsWithFreeSlots,
  cleanTimeLabel,
  hasValidApiTime,
  resolveLiveClasses,
  type WeekdayKey,
} from '../utils/timetable';
import type {
  AssignmentItem,
  DayTimetable,
  NoticeItem,
  PeriodTimingsConfig,
  StudentProfile,
  SubjectAttendance,
  SurveyItem,
  TabId,
} from '../types/etlab';

interface HomeViewProps {
  profile: StudentProfile | null;
  attendance: SubjectAttendance[];
  timetable: DayTimetable[];
  periodTimings: PeriodTimingsConfig;
  notices: NoticeItem[];
  assignments: AssignmentItem[];
  surveys: SurveyItem[];
  loading: boolean;
  updatedAt: number | null;
  onNavigate: (tab: TabId, sub?: string) => void;
  onOpenPeriodTimings: () => void;
  now: Date;
}

function formatSemesterBranchLabel(profile: StudentProfile | null): string {
  const parts: string[] = [];
  if (profile?.currentSem) {
    const rawSem = String(profile.currentSem).trim();
    const semMatch = rawSem.match(/\d+/);
    if (/^s\d+$/i.test(rawSem)) parts.push(rawSem.toUpperCase());
    else if (semMatch) parts.push(`S${semMatch[0]}`);
    else parts.push(rawSem.toUpperCase());
  }

  const rawBranch = (profile?.department || profile?.course || '').trim();
  if (rawBranch) {
    const cleaned = rawBranch
      .replace(/^(b\.?\s*tech|m\.?\s*tech|b\.?\s*e|m\.?\s*e)\s*[-–:]?\s*(in\s+)?/i, '')
      .trim();
    const lower = cleaned.toLowerCase();
    if (lower.includes('electronics') && lower.includes('communication')) parts.push('ECE');
    else if (lower.includes('computer science')) parts.push('CSE');
    else if (lower.includes('electrical') && lower.includes('electronics')) parts.push('EEE');
    else if (lower.includes('mechanical')) parts.push('ME');
    else if (lower.includes('civil')) parts.push('CE');
    else if (lower.includes('information technology')) parts.push('IT');
    else if (lower.includes('artificial intelligence')) parts.push('AI');
    else if (cleaned.length > 0 && cleaned.length <= 20) parts.push(cleaned.toUpperCase());
    else if (cleaned.length > 20) {
      const words = cleaned.split(/\s+/).filter((w) => !/^(and|of|in|the)$/i.test(w));
      const acronym = words.map((w) => w[0]?.toUpperCase() || '').join('').slice(0, 5);
      if (acronym.length >= 2) parts.push(acronym);
    }
  }

  if (parts.length === 0) return 'LIVE SCHEDULE';
  return `${parts.join(' ')} • LIVE SCHEDULE`;
}

export function HomeView({
  profile,
  attendance,
  timetable,
  periodTimings,
  notices,
  assignments,
  surveys,
  loading,
  updatedAt,
  onNavigate,
  onOpenPeriodTimings,
  now,
}: HomeViewProps) {
  const live = useMemo(
    () => resolveLiveClasses(timetable, periodTimings, now),
    [timetable, periodTimings, now]
  );

  const [selectedDayKey, setSelectedDayKey] = useState<WeekdayKey>(live.defaultDayKey);

  // Sync selected tab automatically when date/live status changes the default weekday
  useEffect(() => {
    setSelectedDayKey(live.defaultDayKey);
  }, [live.defaultDayKey]);

  const selectedEntry = useMemo(
    () =>
      live.entries.find((e) => e.key === selectedDayKey) ||
      live.entries.find((e) => e.key === live.defaultDayKey) ||
      live.entries[0] ||
      null,
    [live.entries, live.defaultDayKey, selectedDayKey]
  );

  const sortedSlots = useMemo(
    () =>
      selectedEntry ? buildSortedPeriodsWithFreeSlots(selectedEntry.schedule.periods) : [],
    [selectedEntry]
  );

  const isViewingToday = Boolean(
    selectedEntry && live.todayWeekdayKey && selectedEntry.key === live.todayWeekdayKey
  );

  const scheduleSubtitle = useMemo(() => formatSemesterBranchLabel(profile), [profile]);

  const scheduleTitle = useMemo(() => {
    if (live.isWeekend) return 'Weekend — Upcoming Monday Schedule';
    if (live.isCompleted) {
      return live.upcomingIsMonday
        ? 'Classes Completed — Upcoming Monday'
        : 'Classes Completed — Upcoming Tomorrow';
    }
    if (live.isLunchBreak) return 'Lunch Break — Today’s Schedule';
    if (live.nowPeriod?.subject) return `Now: ${live.nowPeriod.subject}`;
    return "Today's Schedule";
  }, [live.isWeekend, live.isCompleted, live.upcomingIsMonday, live.isLunchBreak, live.nowPeriod]);

  const statusPillClass =
    live.status === 'live'
      ? 'pill--now'
      : live.status === 'lunch'
      ? 'pill--lunch'
      : live.status === 'weekend'
      ? 'pill--weekend'
      : live.status === 'completed'
      ? 'pill--completed'
      : '';

  const totals = useMemo(() => {
    if (attendance.length > 0) {
      const attended = attendance.reduce((s, a) => s + a.attended, 0);
      const total = attendance.reduce((s, a) => s + a.total, 0);
      return { attended, total };
    }
    if (profile?.attendance) {
      return {
        attended: profile.attendance.classesAttended,
        total: profile.attendance.totalClasses,
      };
    }
    return { attended: 0, total: 0 };
  }, [attendance, profile]);

  const hasAttendanceData = totals.total > 0;
  const target = useMemo(
    () => calculateTargetStatus(totals.attended, totals.total, 75),
    [totals.attended, totals.total]
  );

  const attendanceTone: CardTone = !hasAttendanceData
    ? 'indigo-slate'
    : target.isSafe
    ? 'emerald-teal'
    : target.percentage >= 65
    ? 'amber-orange'
    : 'coral-red';

  const pendingSurveys = useMemo(
    () => surveys.filter((s) => s.isOpen && s.isPending),
    [surveys]
  );

  const upcomingAssignments = useMemo(
    () =>
      assignments
        .filter((a) => !/submit|graded|complete/i.test(a.status || ''))
        .slice(0, 3),
    [assignments]
  );

  return (
    <div className="stack-md">
      {/* Student Hero / Greeting Card — Electric Violet → Magenta */}
      <GlassCard as="section" tone="violet-magenta" hero interactive>
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div className="stack-sm" style={{ gap: 4 }}>
            <span className="text-xs muted">{greetingForHour(now.getHours())}</span>
            <h2 className="title-xl">{firstName(profile?.name)}</h2>
            {profile?.course && <p className="text-xs secondary">{profile.course}</p>}
          </div>
          {profile?.currentSem && (
            <span className="pill pill--accent">
              {String(profile.currentSem).toLowerCase().includes('sem')
                ? String(profile.currentSem)
                : `Sem ${profile.currentSem}`}
            </span>
          )}
        </div>
        {updatedAt && (
          <p className="text-xs muted" style={{ marginTop: 10 }}>
            Synced {formatRelativeTime(updatedAt)} • Stored locally on device
          </p>
        )}
      </GlassCard>

      {/* Pending Survey Banner — Amber → Orange */}
      {pendingSurveys.length > 0 && (
        <GlassCard
          as="button"
          tone="amber-orange"
          onClick={() => onNavigate('academics', 'surveys')}
        >
          <div className="row-between">
            <div className="row" style={{ gap: 10 }}>
              <span className="card-accent-icon">
                <ClipboardCheck size={19} />
              </span>
              <div>
                <div className="title-md">
                  {pendingSurveys.length} Pending{' '}
                  {pendingSurveys.length === 1 ? 'Survey' : 'Surveys'}
                </div>
                <p className="text-xs secondary">
                  Open in the in-app Survey Helper (Manual or Quick Fill).
                </p>
              </div>
            </div>
            <ChevronRight size={18} style={{ flexShrink: 0, opacity: 0.8 }} />
          </div>
        </GlassCard>
      )}

      {/* Live Schedule Widget — Cyan → Cobalt */}
      <GlassCard as="section" tone="cyan-cobalt" hero className="live-schedule-card stack-sm">
        {/* Header Row */}
        <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
          <div className="stack-sm" style={{ gap: 3, minWidth: 0 }}>
            <span className="live-schedule__eyebrow">{scheduleSubtitle}</span>
            <h3 className="title-lg live-schedule__title">{scheduleTitle}</h3>
          </div>
          {live.statusLabel && (
            <span className={`pill ${statusPillClass}`}>{live.statusLabel}</span>
          )}
        </div>

        {/* Clean Weekday Selector Pills (No US MM-DD dates) */}
        {live.entries.length > 0 && (
          <div
            className="live-day-pills"
            role="tablist"
            aria-label="Live schedule weekday selector"
            data-no-swipe="true"
          >
            {live.entries.map((entry) => {
              const active = selectedEntry?.key === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`live-day-pill${active ? ' is-active' : ''}${
                    entry.isTodayWeekday && !live.isWeekend ? ' is-today' : ''
                  }`}
                  onClick={() => setSelectedDayKey(entry.key)}
                >
                  {entry.shortUpper}
                </button>
              );
            })}
          </div>
        )}

        {/* Horizontal Scrolling Period Strip (Lightweight — Zero Nested Blur) */}
        {selectedEntry?.schedule.allHoursSuspended || selectedEntry?.schedule.holidayName ? (
          <div className="period-strip-empty">
            <span className="text-sm secondary">
              {selectedEntry.schedule.holidayName || 'Classes suspended for this day.'}
            </span>
          </div>
        ) : sortedSlots.length > 0 ? (
          <div
            className="period-strip"
            data-no-swipe="true"
            aria-label={`${selectedEntry?.label || 'Selected day'} periods`}
          >
            {sortedSlots.map(({ hour, period: p }, idx) => {
              if (!p || !p.subject?.trim()) {
                return (
                  <div key={`free-${hour}`} className="period-chip period-chip--free">
                    <div className="period-chip__top">
                      <span className="period-chip__hour">P{hour}</span>
                    </div>
                    <div className="period-chip__name period-chip__name--muted">Free Period</div>
                  </div>
                );
              }

              const showApiTime = hasValidApiTime(p);
              const startClean = showApiTime ? cleanTimeLabel(p.startTime) : undefined;
              const endClean = showApiTime ? cleanTimeLabel(p.endTime) : undefined;
              const isNow = Boolean(
                isViewingToday && !live.isCompleted && live.nowPeriod?.hour === p.hour
              );
              const isNext = Boolean(
                isViewingToday && !live.isCompleted && !isNow && live.nextPeriod?.hour === p.hour
              );

              return (
                <div
                  key={`${hour}-${p.subjectCode || idx}`}
                  className={`period-chip${isNow ? ' is-now' : isNext ? ' is-next' : ''}${
                    p.suspended ? ' is-suspended' : ''
                  }`}
                >
                  <div className="period-chip__top">
                    <span className="period-chip__hour">P{hour}</span>
                    {isNow && <span className="period-chip__badge is-now">NOW</span>}
                    {isNext && <span className="period-chip__badge is-next">NEXT</span>}
                  </div>
                  {p.subjectCode && (
                    <div className="period-chip__code mono">{p.subjectCode}</div>
                  )}
                  <div className="period-chip__name">{p.subject}</div>
                  {showApiTime && startClean && endClean && (
                    <div className="period-chip__time">
                      {startClean} – {endClean}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : loading ? (
          <div className="period-strip" data-no-swipe="true">
            {[1, 2, 3].map((k) => (
              <div key={k} className="period-chip">
                <div className="skeleton-bar" style={{ width: '40%', height: 12 }} />
                <div className="skeleton-bar" style={{ width: '75%', height: 12 }} />
                <div className="skeleton-bar" style={{ width: '90%', height: 14 }} />
              </div>
            ))}
          </div>
        ) : (
          <div className="period-strip-empty">
            <span className="text-sm secondary">
              No timetable entries synced yet. Pull to refresh to load your schedule.
            </span>
          </div>
        )}

        {/* Action Row: Edit Period Timings Gear + Full Timetable Link */}
        <div className="live-schedule__actions">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            aria-label="Edit Period Timings"
            onClick={onOpenPeriodTimings}
          >
            <Settings2 size={15} />
            <span>Timings</span>
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => onNavigate('timetable')}
          >
            <span>Full Timetable</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </GlassCard>

      {/* Attendance Summary Card (Dynamic Tone) */}
      <GlassCard as="section" tone={attendanceTone} hero interactive>
        <div className="row" style={{ gap: 14 }}>
          <ProgressRing
            percent={target.percentage}
            size={82}
            strokeWidth={9}
            hasData={hasAttendanceData}
          />
          <div className="stack-sm" style={{ gap: 4, flex: 1 }}>
            <div className="row-wrap" style={{ justifyContent: 'space-between', gap: 6 }}>
              <span className="title-md">Attendance</span>
              {!hasAttendanceData ? (
                <span className="pill">NO DATA</span>
              ) : (
                <span className={`pill ${target.isSafe ? 'pill--safe' : 'pill--danger'}`}>
                  {target.isSafe ? '75% SAFE' : 'SHORTAGE'}
                </span>
              )}
            </div>
            <p className="text-xs secondary">{target.label}</p>
            {hasAttendanceData && (
              <p className="text-xs muted">
                {totals.attended} / {totals.total} classes attended
              </p>
            )}
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              style={{ alignSelf: 'flex-start', marginTop: 4 }}
              onClick={() => onNavigate('attendance')}
            >
              Open Calculator <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </GlassCard>

      {/* 3×2 Quick-Access Tile Grid (Real API Views Only) */}
      <section className="stack-sm" aria-label="Quick Access">
        <span className="quick-grid__eyebrow">Quick Access</span>
        <div className="quick-grid">
          {(
            [
              {
                key: 'attendance',
                label: 'Attendance',
                Icon: CheckSquare,
                tone: 'emerald-teal' as CardTone,
                tab: 'attendance' as TabId,
              },
              {
                key: 'assessments',
                label: 'Assessments',
                Icon: ClipboardList,
                tone: 'amber-orange' as CardTone,
                tab: 'academics' as TabId,
                sub: 'internals',
              },
              {
                key: 'results',
                label: 'Results',
                Icon: GraduationCap,
                tone: 'indigo-sky' as CardTone,
                tab: 'academics' as TabId,
                sub: 'results',
              },
              {
                key: 'materials',
                label: 'Study Materials',
                Icon: BookOpen,
                tone: 'purple-violet' as CardTone,
                tab: 'academics' as TabId,
                sub: 'materials',
              },
              {
                key: 'courses',
                label: 'Courses',
                Icon: Library,
                tone: 'cyan-cobalt' as CardTone,
                tab: 'academics' as TabId,
                sub: 'courses',
              },
              {
                key: 'exams',
                label: 'Exams',
                Icon: CalendarRange,
                tone: 'pink-rose' as CardTone,
                tab: 'academics' as TabId,
                sub: 'exams',
              },
            ] as const
          ).map(({ key, label, Icon, tone, tab: targetTab, ...rest }) => {
            const sub = 'sub' in rest ? rest.sub : undefined;
            return (
              <GlassCard
                key={key}
                as="button"
                tone={tone}
                className="quick-tile"
                onClick={() => onNavigate(targetTab, sub)}
              >
                <span className="quick-tile__icon">
                  <Icon size={20} strokeWidth={2.05} />
                </span>
                <span className="quick-tile__label">{label}</span>
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* Notices & Upcoming Assignments Preview */}
      <div className="grid-responsive">
        {upcomingAssignments.length > 0 && (
          <GlassCard as="section" tone="sky-cyan" interactive className="stack-sm">
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <span className="card-accent-icon" style={{ width: 34, height: 34 }}>
                  <FileText size={16} />
                </span>
                <h3 className="title-md">Upcoming Assignments</h3>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onNavigate('academics', 'assignments')}
              >
                All
              </button>
            </div>
            {upcomingAssignments.map((a) => (
              <GlassCard key={a.id} soft tone="sky-cyan" className="stack-sm" style={{ gap: 2 }}>
                <div className="row-between">
                  <span className="text-sm" style={{ fontWeight: 650 }}>
                    {a.title}
                  </span>
                  {a.lastDate && <span className="pill pill--warn">{a.lastDate}</span>}
                </div>
                <span className="text-xs secondary">{a.subject}</span>
              </GlassCard>
            ))}
          </GlassCard>
        )}

        {notices.length > 0 && (
          <GlassCard as="section" tone="sunset-rose" interactive className="stack-sm">
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <span className="card-accent-icon" style={{ width: 34, height: 34 }}>
                  <BellRing size={16} />
                </span>
                <h3 className="title-md">Latest Notices</h3>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onNavigate('more', 'notices')}
              >
                All
              </button>
            </div>
            {notices.slice(0, 3).map((n) => (
              <GlassCard key={n.id} soft tone="sunset-rose" className="stack-sm" style={{ gap: 2 }}>
                <span className="text-sm" style={{ fontWeight: 650 }}>
                  {n.title}
                </span>
                {(n.date || n.postedBy) && (
                  <span className="text-xs secondary">
                    {[n.date, n.postedBy].filter(Boolean).join(' • ')}
                  </span>
                )}
              </GlassCard>
            ))}
          </GlassCard>
        )}
      </div>

      {/* Sync / Quick Tips / Status Card — Sunset Amber → Rose */}
      {!loading &&
        attendance.length === 0 &&
        timetable.length === 0 &&
        notices.length === 0 &&
        upcomingAssignments.length === 0 && (
          <GlassCard as="section" tone="sunset-rose" interactive className="empty-state">
            <span className="card-accent-icon">
              <Sparkles size={20} />
            </span>
            <p className="text-sm secondary">
              Pull to refresh or tap the sync icon in the top bar to fetch live college data.
            </p>
          </GlassCard>
        )}
    </div>
  );
}
