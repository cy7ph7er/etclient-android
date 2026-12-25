import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock } from 'lucide-react';
import { GlassCard, type CardTone } from './GlassCard';
import {
  formatIsoDateLocal,
  isSubstitutionPeriod,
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
  const defaultIdx = useMemo(() => {
    const exact = schedules.findIndex((s) => s.date === todayIso);
    if (exact >= 0) return exact;
    const weekday = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const byDay = schedules.findIndex((s) => (s.day || '').toLowerCase() === weekday);
    return byDay >= 0 ? byDay : 0;
  }, [schedules, todayIso, now]);

  const [selectedIdx, setSelectedIdx] = useState(defaultIdx);

  useEffect(() => {
    setSelectedIdx(defaultIdx);
  }, [defaultIdx]);

  const live = useMemo(() => resolveLiveClasses(schedules, now), [schedules, now]);
  const activeDay = schedules[selectedIdx] || null;
  const isToday = activeDay?.date === todayIso || (live.todaySchedule && activeDay?.date === live.todaySchedule.date);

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
            const labelDay = day.day ? day.day.slice(0, 3) : day.date;
            const datePart = day.date ? day.date.slice(5) : '';
            const active = idx === selectedIdx;
            const isTodayChip = day.date === todayIso;
            return (
              <button
                key={day.date || `${day.day}-${idx}`}
                type="button"
                role="tab"
                aria-selected={active}
                className={`segment-pill${active ? ' is-active' : ''}`}
                onClick={() => setSelectedIdx(idx)}
              >
                {labelDay}
                {datePart ? ` ${datePart}` : ''}
                {isTodayChip ? ' • Today' : ''}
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

      {activeDay && !live.usesExplicitTimes && isToday && activeDay.periods.length > 0 && (
        <div className="banner-info">
          <Clock size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            This college API returns period numbers without exact bell times, so periods are shown
            in order rather than guessing clock timings.
          </span>
        </div>
      )}

      {activeDay?.allHoursSuspended || activeDay?.holidayName ? (
        <GlassCard as="section" tone="sunset-rose" className="empty-state">
          <h3 className="title-md">{activeDay.holidayName || 'Classes Suspended'}</h3>
          <p className="text-xs secondary">No regular sessions scheduled for this day.</p>
        </GlassCard>
      ) : activeDay && activeDay.periods.length > 0 ? (
        <div className="grid-responsive">
          {activeDay.periods
            .slice()
            .sort((a, b) => a.hour - b.hour)
            .map((p, i) => {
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
                  key={`${p.hour}-${p.subjectCode || i}`}
                  as="article"
                  tone={tone}
                  hero={isNow}
                  interactive
                  className="stack-sm"
                  style={{ gap: 6, opacity: p.suspended ? 0.65 : 1 }}
                >
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className="pill">H{p.hour}</span>
                      {p.startTime && p.endTime && (
                        <span className="text-xs secondary">
                          {p.startTime} – {p.endTime}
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
