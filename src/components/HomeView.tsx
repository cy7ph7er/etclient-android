import { useMemo } from 'react';
import {
  BellRing,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Sparkles,
} from 'lucide-react';
import { GlassCard, type CardTone } from './GlassCard';
import { ProgressRing } from './ProgressRing';
import { calculateTargetStatus } from '../utils/attendance';
import { firstName, formatRelativeTime, greetingForHour } from '../utils/format';
import { cleanTimeLabel, resolveLiveClasses } from '../utils/timetable';
import type {
  AssignmentItem,
  DayTimetable,
  NoticeItem,
  StudentProfile,
  SubjectAttendance,
  SurveyItem,
  TabId,
} from '../types/etlab';

interface HomeViewProps {
  profile: StudentProfile | null;
  attendance: SubjectAttendance[];
  timetable: DayTimetable[];
  notices: NoticeItem[];
  assignments: AssignmentItem[];
  surveys: SurveyItem[];
  loading: boolean;
  updatedAt: number | null;
  onNavigate: (tab: TabId, sub?: string) => void;
  now: Date;
}

export function HomeView({
  profile,
  attendance,
  timetable,
  notices,
  assignments,
  surveys,
  loading,
  updatedAt,
  onNavigate,
  now,
}: HomeViewProps) {
  const live = useMemo(() => resolveLiveClasses(timetable, now), [timetable, now]);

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

  // Dynamic Attendance tone: Indigo-Slate (no data), Emerald-Teal (>=75%), Amber (65–74.9%), Coral Red (<65%)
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

      {/* Primary Hero Grid: Today's Class (Cyan→Cobalt) + Attendance (Dynamic Tone) */}
      <div className="grid-responsive">
        <GlassCard as="section" tone="cyan-cobalt" hero interactive className="stack-sm">
          <div className="row-between">
            <div className="row" style={{ gap: 8 }}>
              <span className="card-accent-icon" style={{ width: 34, height: 34 }}>
                <CalendarClock size={17} />
              </span>
              <span className="title-md">Today&apos;s Class</span>
            </div>
            {live.nowPeriod ? (
              <span className="pill pill--now">NOW</span>
            ) : live.nextPeriod ? (
              <span className="pill pill--accent">NEXT</span>
            ) : null}
          </div>

          {live.nowPeriod ? (
            <div className="stack-sm" style={{ gap: 4 }}>
              <div className="title-lg">{live.nowPeriod.subject}</div>
              <p className="text-xs secondary">
                Hour {live.nowPeriod.hour}
                {live.nowPeriod.startTime && live.nowPeriod.endTime
                  ? ` • ${live.nowPeriod.startTime} – ${live.nowPeriod.endTime}`
                  : ''}
                {live.nowPeriod.teacherName ? ` • ${live.nowPeriod.teacherName}` : ''}
              </p>
              {live.nextPeriod && (
                <GlassCard soft tone="cyan-cobalt" className="row-between" style={{ marginTop: 6 }}>
                  <span className="text-xs secondary">
                    Next: <strong>{live.nextPeriod.subject}</strong>
                    {live.nextPeriod.startTime ? ` at ${live.nextPeriod.startTime}` : ''}
                  </span>
                  <span className="pill pill--accent">NEXT</span>
                </GlassCard>
              )}
            </div>
          ) : live.nextPeriod ? (
            <div className="stack-sm" style={{ gap: 4 }}>
              <div className="title-lg">{live.nextPeriod.subject}</div>
              <p className="text-xs secondary">
                Hour {live.nextPeriod.hour}
                {cleanTimeLabel(live.nextPeriod.startTime) && cleanTimeLabel(live.nextPeriod.endTime)
                  ? ` • ${cleanTimeLabel(live.nextPeriod.startTime)} – ${cleanTimeLabel(live.nextPeriod.endTime)}`
                  : ' • Exact bell times not provided by portal'}
                {live.nextPeriod.teacherName ? ` • ${live.nextPeriod.teacherName}` : ''}
              </p>
            </div>
          ) : loading ? (
            <div className="stack-sm">
              <div className="skeleton-bar" style={{ width: '70%' }} />
              <div className="skeleton-bar" style={{ width: '48%' }} />
            </div>
          ) : (
            <p className="text-sm secondary">
              {live.todaySchedule?.holidayName
                ? `Holiday: ${live.todaySchedule.holidayName}`
                : 'No remaining classes scheduled for today.'}
            </p>
          )}

          <button
            type="button"
            className="btn btn--ghost btn--sm"
            style={{ alignSelf: 'flex-start', marginTop: 4 }}
            onClick={() => onNavigate('timetable')}
          >
            View Timetable <ChevronRight size={14} />
          </button>
        </GlassCard>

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
      </div>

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
