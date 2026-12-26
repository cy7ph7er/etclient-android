import { useMemo, useState } from 'react';
import { CalendarDays, Minus, Plus, RotateCcw } from 'lucide-react';
import { GlassCard, type CardTone } from './GlassCard';
import { ProgressRing } from './ProgressRing';
import { applyWhatIf, calculateTargetStatus } from '../utils/attendance';
import type {
  AttendanceDayRecord,
  DutyLeaveData,
  SubjectAttendance,
} from '../types/etlab';

type SubView = 'subjects' | 'calendar' | 'duty';

interface AttendanceViewProps {
  subView?: SubView;
  onChangeSubView?: (next: SubView) => void;
  subjects: SubjectAttendance[];
  dutyLeaves: DutyLeaveData | null;
  dayRecords: Record<string, AttendanceDayRecord[]>;
  calendarYear: number;
  calendarMonth: number;
  onChangeCalendarMonth: (year: number, month: number) => void;
  loading: boolean;
  unsupported: boolean;
}

export function AttendanceView({
  subView: controlledSubView,
  onChangeSubView,
  subjects,
  dutyLeaves,
  dayRecords,
  calendarYear,
  calendarMonth,
  onChangeCalendarMonth,
  loading,
  unsupported,
}: AttendanceViewProps) {
  const [localSubView, setLocalSubView] = useState<SubView>('subjects');
  const subView = controlledSubView ?? localSubView;
  const setSubView = (next: SubView) => {
    setLocalSubView(next);
    onChangeSubView?.(next);
  };
  const [whatIfMap, setWhatIfMap] = useState<Record<string, { attend: number; miss: number }>>({});
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const adjustWhatIf = (key: string, field: 'attend' | 'miss', delta: number) => {
    setWhatIfMap((prev) => {
      const cur = prev[key] || { attend: 0, miss: 0 };
      const next = Math.max(0, cur[field] + delta);
      return { ...prev, [key]: { ...cur, [field]: next } };
    });
  };

  const resetWhatIf = (key: string) => {
    setWhatIfMap((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const calendarCells = useMemo(() => {
    const first = new Date(calendarYear, calendarMonth - 1, 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(calendarYear, calendarMonth, 0).getDate();
    const cells: Array<{ iso: string | null; day: number | null; records: AttendanceDayRecord[] }> =
      [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ iso: null, day: null, records: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      cells.push({ iso, day: d, records: dayRecords[iso] || [] });
    }
    return cells;
  }, [calendarYear, calendarMonth, dayRecords]);

  const monthLabel = new Date(calendarYear, calendarMonth - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  if (unsupported) {
    return (
      <GlassCard tone="indigo-slate" className="empty-state">
        <p className="text-sm secondary">Attendance is not exposed by this college portal.</p>
      </GlassCard>
    );
  }

  return (
    <div className="stack-md">
      <div className="segment-scroll">
        <button
          type="button"
          className={`segment-pill${subView === 'subjects' ? ' is-active' : ''}`}
          onClick={() => setSubView('subjects')}
        >
          Subjects &amp; What-If
        </button>
        <button
          type="button"
          className={`segment-pill${subView === 'calendar' ? ' is-active' : ''}`}
          onClick={() => setSubView('calendar')}
        >
          Dot Calendar
        </button>
        {dutyLeaves && (
          <button
            type="button"
            className={`segment-pill${subView === 'duty' ? ' is-active' : ''}`}
            onClick={() => setSubView('duty')}
          >
            Duty Leaves
          </button>
        )}
      </div>

      {subView === 'subjects' && (
        <div className="grid-responsive">
          {loading && subjects.length === 0 && (
            <>
              <GlassCard tone="emerald-teal" className="stack-sm">
                <div className="skeleton-bar" style={{ width: '60%' }} />
                <div className="skeleton-bar" style={{ width: '40%' }} />
              </GlassCard>
              <GlassCard tone="cyan-cobalt" className="stack-sm">
                <div className="skeleton-bar" style={{ width: '65%' }} />
                <div className="skeleton-bar" style={{ width: '45%' }} />
              </GlassCard>
            </>
          )}

          {subjects.map((sub) => {
            const wi = whatIfMap[sub.key] || { attend: 0, miss: 0 };
            const hasWhatIf = wi.attend > 0 || wi.miss > 0;
            const totalAfter = sub.total + wi.attend + wi.miss;
            const hasData = totalAfter > 0;
            const status = hasWhatIf
              ? applyWhatIf(sub.attended, sub.total, wi.attend, wi.miss, sub.target || 75)
              : calculateTargetStatus(sub.attended, sub.total, sub.target || 75);

            const tone: CardTone = !hasData
              ? 'indigo-slate'
              : status.isSafe
              ? 'emerald-teal'
              : status.percentage >= 65
              ? 'amber-orange'
              : 'coral-red';

            return (
              <GlassCard key={sub.key} as="article" tone={tone} interactive className="stack-sm">
                <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
                  <ProgressRing
                    percent={status.percentage}
                    size={66}
                    strokeWidth={7}
                    hasData={hasData}
                  />
                  <div className="stack-sm" style={{ gap: 3, flex: 1 }}>
                    <div className="row-between" style={{ alignItems: 'flex-start' }}>
                      <h3 className="title-md" style={{ fontSize: '0.96rem' }}>
                        {sub.subject}
                      </h3>
                      {sub.code && <span className="pill">{sub.code}</span>}
                    </div>
                    <p className="text-xs secondary">
                      {sub.attended + wi.attend} / {totalAfter} classes
                      {sub.dutyLeaveHours > 0 ? ` • DL: ${sub.dutyLeaveHours}h` : ''}
                      {sub.teacherName ? ` • ${sub.teacherName}` : ''}
                    </p>
                    <p
                      className={`text-xs ${
                        !hasData ? 'muted' : status.isSafe ? 'safe-text' : 'danger-text'
                      }`}
                      style={{ fontWeight: 650 }}
                    >
                      {status.label}
                    </p>
                  </div>
                </div>

                {sub.splitComponents && sub.splitComponents.length > 0 && (
                  <div className="stack-sm" style={{ gap: 6 }}>
                    {sub.splitComponents.map((comp, i) => (
                      <GlassCard
                        key={comp.key || `${comp.code}-${i}`}
                        soft
                        tone={comp.total === 0 ? 'indigo-slate' : comp.percentage >= 75 ? 'emerald-teal' : 'coral-red'}
                        className="row-between"
                      >
                        <div style={{ minWidth: 0 }}>
                          <div className="text-xs" style={{ fontWeight: 650 }}>
                            {comp.subjectType || comp.code || comp.subject}
                          </div>
                          <div className="text-xs secondary">
                            {comp.attended} / {comp.total} classes
                          </div>
                        </div>
                        <span
                          className={`pill ${
                            comp.total === 0
                              ? ''
                              : comp.percentage >= 75
                              ? 'pill--safe'
                              : 'pill--danger'
                          }`}
                        >
                          {comp.total === 0 ? 'NO DATA' : `${comp.percentage.toFixed(1)}%`}
                        </span>
                      </GlassCard>
                    ))}
                  </div>
                )}

                <GlassCard soft tone={tone} className="stack-sm" style={{ gap: 8 }}>
                  <div className="row-between">
                    <span className="text-xs secondary" style={{ fontWeight: 650 }}>
                      What-If Planner
                    </span>
                    {hasWhatIf && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        style={{ minHeight: 30, padding: '2px 8px' }}
                        onClick={() => resetWhatIf(sub.key)}
                      >
                        <RotateCcw size={12} /> Reset
                      </button>
                    )}
                  </div>
                  <div className="grid-2 whatif-grid">
                    <div className="row-between" style={{ gap: 4 }}>
                      <span className="text-xs safe-text" style={{ fontWeight: 650 }}>
                        +Attend ({wi.attend})
                      </span>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 34, height: 34 }}
                          aria-label={`Decrease attend count for ${sub.subject}`}
                          onClick={() => adjustWhatIf(sub.key, 'attend', -1)}
                        >
                          <Minus size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 34, height: 34 }}
                          aria-label={`Increase attend count for ${sub.subject}`}
                          onClick={() => adjustWhatIf(sub.key, 'attend', 1)}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="row-between" style={{ gap: 4 }}>
                      <span className="text-xs danger-text" style={{ fontWeight: 650 }}>
                        +Miss ({wi.miss})
                      </span>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 34, height: 34 }}
                          aria-label={`Decrease miss count for ${sub.subject}`}
                          onClick={() => adjustWhatIf(sub.key, 'miss', -1)}
                        >
                          <Minus size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 34, height: 34 }}
                          aria-label={`Increase miss count for ${sub.subject}`}
                          onClick={() => adjustWhatIf(sub.key, 'miss', 1)}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              </GlassCard>
            );
          })}

          {!loading && subjects.length === 0 && (
            <GlassCard tone="indigo-slate" className="empty-state">
              <p className="text-sm secondary">No attendance records returned for this semester.</p>
            </GlassCard>
          )}
        </div>
      )}

      {subView === 'calendar' && (
        <GlassCard as="section" tone="indigo-sky" interactive className="stack-md">
          <div className="row-between">
            <div className="row" style={{ gap: 8 }}>
              <span className="card-accent-icon" style={{ width: 34, height: 34 }}>
                <CalendarDays size={17} />
              </span>
              <h3 className="title-md">{monthLabel}</h3>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  const prev = new Date(calendarYear, calendarMonth - 2, 1);
                  onChangeCalendarMonth(prev.getFullYear(), prev.getMonth() + 1);
                }}
              >
                Prev
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  const next = new Date(calendarYear, calendarMonth, 1);
                  onChangeCalendarMonth(next.getFullYear(), next.getMonth() + 1);
                }}
              >
                Next
              </button>
            </div>
          </div>

          <div className="dot-calendar">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <div
                key={i}
                className="text-xs secondary"
                style={{ textAlign: 'center', fontWeight: 700, paddingBottom: 4 }}
              >
                {d}
              </div>
            ))}
            {calendarCells.map((cell, idx) => {
              if (!cell.iso || cell.day === null) {
                return <div key={idx} className="dot-cell dot-cell--empty" />;
              }
              const isSelected = selectedDay === cell.iso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={`dot-cell${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedDay(cell.iso)}
                >
                  <span style={{ fontWeight: 650 }}>{cell.day}</span>
                  {cell.records.length > 0 && (
                    <div className="dot-row">
                      {cell.records.slice(0, 6).map((r, ri) => (
                        <span
                          key={ri}
                          className={`status-dot ${
                            r.status === 'present'
                              ? 'status-dot--p'
                              : r.status === 'absent'
                              ? 'status-dot--a'
                              : 'status-dot--dl'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="row-wrap text-xs secondary">
            <span className="row" style={{ gap: 5 }}>
              <span className="status-dot status-dot--p" /> Present
            </span>
            <span className="row" style={{ gap: 5 }}>
              <span className="status-dot status-dot--a" /> Absent
            </span>
            <span className="row" style={{ gap: 5 }}>
              <span className="status-dot status-dot--dl" /> Duty Leave
            </span>
          </div>

          {selectedDay && (
            <GlassCard soft tone="indigo-sky" className="stack-sm">
              <div className="title-md">{selectedDay}</div>
              {(dayRecords[selectedDay] || []).length === 0 ? (
                <p className="text-xs secondary">No marked hours for this date.</p>
              ) : (
                (dayRecords[selectedDay] || []).map((rec, i) => (
                  <div key={i} className="row-between">
                    <span className="text-xs">
                      {rec.hour ? `H${rec.hour} • ` : ''}
                      {rec.subject || rec.subjectCode || 'Period'}
                    </span>
                    <span
                      className={`pill ${
                        rec.status === 'present'
                          ? 'pill--safe'
                          : rec.status === 'absent'
                          ? 'pill--danger'
                          : 'pill--warn'
                      }`}
                    >
                      {rec.status === 'duty_leave' ? 'Duty Leave' : rec.status}
                    </span>
                  </div>
                ))
              )}
            </GlassCard>
          )}
        </GlassCard>
      )}

      {subView === 'duty' && dutyLeaves && (
        <div className="stack-md">
          {dutyLeaves.summary && (
            <GlassCard as="section" tone="emerald-teal" hero className="grid-2">
              <div>
                <div className="text-xs secondary">Approved</div>
                <div className="title-xl safe-text">{dutyLeaves.summary.approvedRequests}</div>
              </div>
              <div>
                <div className="text-xs secondary">Pending</div>
                <div className="title-xl warn-text">{dutyLeaves.summary.pendingRequests}</div>
              </div>
              <div>
                <div className="text-xs secondary">Attendance Added</div>
                <div className="title-lg">{dutyLeaves.summary.attendanceAdded}h</div>
              </div>
              <div>
                <div className="text-xs secondary">Total Requests</div>
                <div className="title-lg">{dutyLeaves.summary.totalRequests}</div>
              </div>
            </GlassCard>
          )}

          <div className="grid-responsive">
            {dutyLeaves.requests.map((dl) => (
              <GlassCard
                key={dl.id}
                tone={/approv/i.test(dl.status) ? 'emerald-teal' : /reject/i.test(dl.status) ? 'coral-red' : 'amber-orange'}
                interactive
                className="stack-sm"
                style={{ gap: 4 }}
              >
                <div className="row-between">
                  <span className="title-md">{dl.reason}</span>
                  <span
                    className={`pill ${
                      /approv/i.test(dl.status)
                        ? 'pill--safe'
                        : /reject/i.test(dl.status)
                        ? 'pill--danger'
                        : 'pill--warn'
                    }`}
                  >
                    {dl.status}
                  </span>
                </div>
                <p className="text-xs secondary">
                  {dl.startDate}
                  {dl.endDate && dl.endDate !== dl.startDate ? ` → ${dl.endDate}` : ''}
                  {dl.hours ? ` • ${dl.hours}h` : ''}
                </p>
              </GlassCard>
            ))}
          </div>

          {dutyLeaves.requests.length === 0 && (
            <GlassCard tone="emerald-teal" className="empty-state">
              <p className="text-sm secondary">No duty leave records found.</p>
            </GlassCard>
          )}
        </div>
      )}
    </div>
  );
}
