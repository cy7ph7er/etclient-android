import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Info } from 'lucide-react';
import { GlassCard, type CardTone } from './GlassCard';
import {
  buildSortedPeriodsWithFreeSlots,
  cleanTimeLabel,
  hasValidApiTime,
  isSubstitutionPeriod,
  resolveLiveClasses,
  type WeekdayKey,
} from '../utils/timetable';
import type { DayTimetable, PeriodTimingsConfig } from '../types/etlab';

interface TimetableViewProps {
  schedules: DayTimetable[];
  periodTimings: PeriodTimingsConfig;
  loading: boolean;
  unsupported: boolean;
  now: Date;
}

const PERIOD_TONES: CardTone[] = [
  'cyan-cobalt',
  'indigo-sky',
  'purple-violet',
  'emerald-teal',
  'sky-cyan',
  'violet-magenta',
];

export function TimetableView({
  schedules,
  periodTimings,
  loading,
  unsupported,
  now,
}: TimetableViewProps) {
  const live = useMemo(
    () => resolveLiveClasses(schedules, periodTimings, now),
    [schedules, periodTimings, now]
  );

  const [selectedKey, setSelectedKey] = useState<WeekdayKey>(live.defaultDayKey);
  const pillBarRef = useRef<HTMLDivElement | null>(null);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setSelectedKey(live.defaultDayKey);
  }, [live.defaultDayKey]);

  // Horizontally center active pill inside the bar without yanking vertical scroll
  useEffect(() => {
    const bar = pillBarRef.current;
    const pill = activePillRef.current;
    if (!bar || !pill) return;
    const targetLeft = pill.offsetLeft - bar.clientWidth / 2 + pill.clientWidth / 2;
    bar.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [selectedKey, live.entries.length]);

  const activeEntry = useMemo(
    () =>
      live.entries.find((e) => e.key === selectedKey) ||
      live.entries.find((e) => e.key === live.defaultDayKey) ||
      live.entries[0] ||
      null,
    [live.entries, live.defaultDayKey, selectedKey]
  );

  const activeDay = activeEntry?.schedule || null;
  const isViewingToday = Boolean(
    activeEntry && live.todayWeekdayKey && activeEntry.key === live.todayWeekdayKey
  );

  const sortedSlots = useMemo(
    () => (activeDay ? buildSortedPeriodsWithFreeSlots(activeDay.periods) : []),
    [activeDay]
  );

  if (unsupported) {
    return (
      <GlassCard tone="cyan-cobalt" className="empty-state">
        <p className="text-sm secondary">Timetable is not exposed by this college portal.</p>
      </GlassCard>
    );
  }

  return (
    <div className="stack-md">
      {live.entries.length > 0 && (
        <div
          ref={pillBarRef}
          className="segment-scroll segment-scroll--padded"
          role="tablist"
          aria-label="Timetable days"
          data-no-swipe="true"
        >
          {live.entries.map((entry) => {
            const active = activeEntry?.key === entry.key;
            const showDot = entry.isTodayWeekday && !live.isWeekend;
            return (
              <button
                key={entry.key}
                ref={active ? activePillRef : undefined}
                type="button"
                role="tab"
                aria-selected={active}
                className={`segment-pill day-pill day-pill--clean${active ? ' is-active' : ''}`}
                onClick={() => setSelectedKey(entry.key)}
              >
                <span className="day-pill__day">
                  {entry.label}
                  {showDot ? ' •' : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {loading && live.entries.length === 0 && (
        <div className="stack-sm">
          <GlassCard tone="cyan-cobalt">
            <div className="skeleton-bar" style={{ width: '70%' }} />
          </GlassCard>
          <GlassCard tone="indigo-sky">
            <div className="skeleton-bar" style={{ width: '60%' }} />
          </GlassCard>
        </div>
      )}

      {live.isOutdatedWeek && live.entries.length > 0 && (
        <div className="timetable-sync-note">
          <Info size={14} style={{ flexShrink: 0, opacity: 0.78 }} />
          <span>Weekly schedule synced from portal</span>
        </div>
      )}

      {activeDay?.allHoursSuspended || activeDay?.holidayName ? (
        <GlassCard as="section" tone="sunset-rose" className="empty-state">
          <h3 className="title-md">{activeDay.holidayName || 'Classes Suspended'}</h3>
          <p className="text-xs secondary">No regular sessions scheduled for this day.</p>
        </GlassCard>
      ) : activeDay && sortedSlots.length > 0 ? (
        <div className="grid-responsive">
          {sortedSlots.map(({ hour, period: p }, i) => {
            if (!p || !p.subject?.trim()) {
              return (
                <GlassCard
                  key={`free-${hour}`}
                  as="article"
                  soft
                  tone="slate-violet"
                  className="row-between"
                  style={{ opacity: 0.72 }}
                >
                  <div className="row" style={{ gap: 8 }}>
                    <span className="pill">H{hour}</span>
                    <span className="text-xs secondary">Free / No Class</span>
                  </div>
                </GlassCard>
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
            const substituted = isSubstitutionPeriod(p);
            const tone: CardTone = isNow
              ? 'cyan-cobalt'
              : substituted
              ? 'amber-orange'
              : PERIOD_TONES[i % PERIOD_TONES.length];

            return (
              <GlassCard
                key={`${hour}-${p.subjectCode || i}`}
                as="article"
                tone={tone}
                hero={isNow}
                interactive
                className="stack-sm"
                style={{ gap: 6, opacity: p.suspended ? 0.65 : 1 }}
              >
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="pill">H{hour}</span>
                    {showApiTime && startClean && endClean && (
                      <span className="text-xs secondary">
                        {startClean} – {endClean}
                      </span>
                    )}
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    {isNow && <span className="pill pill--now">NOW</span>}
                    {!isNow && isNext && <span className="pill pill--accent">NEXT</span>}
                    {substituted && (
                      <span className="pill pill--warn">
                        <ArrowLeftRight size={11} /> Sub
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="title-md">
                    {p.subject || (p.suspended ? 'Suspended' : 'Free Period')}
                  </h3>
                  {(p.subjectCode || p.teacherName) && (
                    <p className="text-xs secondary">
                      {[p.subjectCode, p.teacherName].filter(Boolean).join(' • ')}
                    </p>
                  )}
                </div>

                {substituted && (p.regularSubject || p.inPlaceOf) && (
                  <p className="text-xs warn-text">
                    Substitution for: {p.regularSubject || p.inPlaceOf}
                  </p>
                )}

                {p.suspended && p.suspensionReason && (
                  <p className="text-xs danger-text">{p.suspensionReason}</p>
                )}

                {p.attendanceStatus && (
                  <span
                    className={`pill ${
                      /pres/i.test(p.attendanceStatus)
                        ? 'pill--safe'
                        : /abs/i.test(p.attendanceStatus)
                        ? 'pill--danger'
                        : /duty/i.test(p.attendanceStatus)
                        ? 'pill--warn'
                        : ''
                    }`}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    {p.attendanceStatus.replace(/_/g, ' ')}
                  </span>
                )}
              </GlassCard>
            );
          })}
        </div>
      ) : !loading ? (
        <GlassCard tone="cyan-cobalt" className="empty-state">
          <p className="text-sm secondary">No timetable entries available for the selected day.</p>
        </GlassCard>
      ) : null}
    </div>
  );
}
