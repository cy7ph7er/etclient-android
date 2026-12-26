import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Clock } from 'lucide-react';
import { GlassCard, type CardTone } from './GlassCard';
import {
  buildSortedPeriodsWithFreeSlots,
  cleanTimeLabel,
  formatIsoDateLocal,
  formatShortIndianDate,
  formatWeekdayShort,
  isSubstitutionPeriod,
  pickDefaultDayIndex,
  resolveLiveClasses,
} from '../utils/timetable';
import type { DayTimetable } from '../types/etlab';

interface TimetableViewProps {
  schedules: DayTimetable[];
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

export function TimetableView({ schedules, loading, unsupported, now }: TimetableViewProps) {
  const todayIso = formatIsoDateLocal(now);
  const defaultIdx = useMemo(() => pickDefaultDayIndex(schedules, now), [schedules, now]);
  const [selectedIdx, setSelectedIdx] = useState(defaultIdx);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setSelectedIdx(defaultIdx);
  }, [defaultIdx]);

  useEffect(() => {
    activePillRef.current?.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [selectedIdx, schedules.length]);

  const live = useMemo(() => resolveLiveClasses(schedules, now), [schedules, now]);
  const activeDay = schedules[selectedIdx] || null;
  const isToday = Boolean(
    activeDay &&
      (activeDay.date === todayIso ||
        (live.todaySchedule && activeDay.date === live.todaySchedule.date))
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
      {schedules.length > 0 && (
        <div className="segment-scroll" role="tablist" aria-label="Timetable days">
          {schedules.map((day, idx) => {
            const labelDay = formatWeekdayShort(day.day, day.date);
            const shortDate = formatShortIndianDate(day.date);
            const active = idx === selectedIdx;
            const isTodayChip = day.date === todayIso;
            return (
              <button
                key={day.date || `${day.day}-${idx}`}
                ref={active ? activePillRef : undefined}
                type="button"
                role="tab"
                aria-selected={active}
                className={`segment-pill day-pill${active ? ' is-active' : ''}`}
                onClick={() => setSelectedIdx(idx)}
              >
                <span className="day-pill__day">
                  {labelDay}
                  {isTodayChip ? ' •' : ''}
                </span>
                {shortDate && <span className="day-pill__date">{shortDate}</span>}
              </button>
            );
          })}
        </div>
      )}

      {loading && schedules.length === 0 && (
        <div className="stack-sm">
          <GlassCard tone="cyan-cobalt"><div className="skeleton-bar" style={{ width: '70%' }} /></GlassCard>
          <GlassCard tone="indigo-sky"><div className="skeleton-bar" style={{ width: '60%' }} /></GlassCard>
        </div>
      )}

      {activeDay && !live.usesExplicitTimes && isToday && sortedSlots.length > 0 && (
        <div className="banner-info">
          <Clock size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Period numbers are shown in order because this college API did not return bell timings.
          </span>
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

            const startClean = cleanTimeLabel(p.startTime);
            const endClean = cleanTimeLabel(p.endTime);
            const hasValidTime = Boolean(startClean && endClean);
            const isNow = Boolean(isToday && live.nowPeriod?.hour === p.hour && live.usesExplicitTimes);
            const isNext = Boolean(isToday && live.nextPeriod?.hour === p.hour);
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
                    {hasValidTime && (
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
