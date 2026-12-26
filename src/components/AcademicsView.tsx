import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarRange,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  Library,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  Ticket,
  User,
} from 'lucide-react';
import { GlassCard } from './GlassCard';
import { isPaymentActionText, isPaymentBlocked } from '../config/security';
import type {
  AcademicsSection,
  EvaluationsData,
  HallTicketItem,
  InternalMarkItem,
  StudyMaterialItem,
  SubjectAttendance,
  SurveyItem,
  TeacherItem,
  UniversityResultsData,
} from '../types/etlab';

interface AcademicsViewProps {
  section?: AcademicsSection;
  onChangeSection?: (next: AcademicsSection) => void;
  results: UniversityResultsData | null;
  resultsUnsupported: boolean;
  onSelectResultSem?: (semPos: number) => void;
  internalMarks: InternalMarkItem[];
  evaluations: EvaluationsData | null;
  evalsUnsupported: boolean;
  materials: StudyMaterialItem[];
  materialsUnsupported: boolean;
  subjects: SubjectAttendance[];
  teachers: TeacherItem[];
  surveys: SurveyItem[];
  surveysUnsupported: boolean;
  hallTickets: HallTicketItem[];
  hallTicketsUnsupported: boolean;
  onOpenSurvey: (mode: 'spa' | 'classic', survey?: SurveyItem) => void;
  onOpenSafeLink: (url: string) => void;
  onPaymentBlocked: () => void;
  onRefresh: () => void;
  loading: boolean;
}

interface CourseSummary {
  key: string;
  name: string;
  code?: string;
  type?: string;
  teacherName?: string;
  teacherEmail?: string;
  teacherPhone?: string;
  designation?: string;
  splitTypes: string[];
}

export function AcademicsView({
  section: controlledSection,
  onChangeSection,
  results,
  resultsUnsupported,
  onSelectResultSem,
  internalMarks,
  evaluations,
  evalsUnsupported,
  materials,
  materialsUnsupported,
  subjects,
  teachers,
  surveys,
  surveysUnsupported,
  hallTickets,
  hallTicketsUnsupported,
  onOpenSurvey,
  onOpenSafeLink,
  onPaymentBlocked,
  onRefresh,
  loading,
}: AcademicsViewProps) {
  // Always keep core Quick-Access destinations reachable so empty/pending modules
  // open a clean empty state with a Refresh button instead of bouncing back.
  const sections = useMemo(() => {
    const out: Array<{ id: AcademicsSection; label: string }> = [
      { id: 'results', label: 'Results & SGPA' },
      { id: 'internals', label: 'Assessments' },
    ];
    if (!evalsUnsupported || (evaluations?.assignments || []).length > 0) {
      out.push({ id: 'assignments', label: 'Assignments' });
    }
    out.push({ id: 'materials', label: 'Study Materials' });
    out.push({ id: 'courses', label: 'Courses' });
    if (!surveysUnsupported) out.push({ id: 'surveys', label: 'Surveys' });
    out.push({ id: 'exams', label: 'Exams' });
    return out;
  }, [evalsUnsupported, evaluations?.assignments, surveysUnsupported]);

  const [localSection, setLocalSection] = useState<AcademicsSection>(
    controlledSection || sections[0]?.id || 'results'
  );
  const section = controlledSection ?? localSection;
  const setSection = (next: AcademicsSection) => {
    setLocalSection(next);
    onChangeSection?.(next);
  };

  const tabBarRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (sections.length > 0 && !sections.some((s) => s.id === section)) {
      setLocalSection(sections[0].id);
      onChangeSection?.(sections[0].id);
    }
  }, [sections, section, onChangeSection]);

  // Horizontally center the active Academics tab without yanking vertical scroll
  useEffect(() => {
    const bar = tabBarRef.current;
    const pill = activeTabRef.current;
    if (!bar || !pill) return;
    const targetLeft = pill.offsetLeft - bar.clientWidth / 2 + pill.clientWidth / 2;
    bar.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [section, sections.length]);

  const courseList = useMemo<CourseSummary[]>(() => {
    const byKey = new Map<string, CourseSummary>();
    const norm = (s?: string) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

    for (const s of subjects) {
      const k = norm(s.code) || norm(s.subject);
      if (!k) continue;
      byKey.set(k, {
        key: s.key || k,
        name: s.subject,
        code: s.code || undefined,
        type: s.subjectType,
        teacherName: s.teacherName,
        splitTypes: (s.splitComponents || [])
          .map((c) => c.subjectType || c.code)
          .filter(Boolean) as string[],
      });
    }

    for (const t of teachers) {
      if (!t.subject) continue;
      const tSubjNorm = norm(t.subject);
      const matched = Array.from(byKey.values()).find(
        (c) =>
          norm(c.name) === tSubjNorm ||
          (c.code && tSubjNorm.includes(norm(c.code))) ||
          norm(c.name).includes(tSubjNorm) ||
          tSubjNorm.includes(norm(c.name))
      );
      if (matched) {
        if (!matched.teacherName) matched.teacherName = t.name;
        if (!matched.teacherEmail && t.email) matched.teacherEmail = t.email;
        if (!matched.teacherPhone && t.phone) matched.teacherPhone = t.phone;
        if (!matched.designation && t.designation) matched.designation = t.designation;
      } else {
        byKey.set(`t-${tSubjNorm}`, {
          key: `teacher-${t.id}`,
          name: t.subject,
          teacherName: t.name,
          teacherEmail: t.email,
          teacherPhone: t.phone,
          designation: t.designation,
          splitTypes: [],
        });
      }
    }

    return Array.from(byKey.values()).sort((a, b) =>
      (a.code || a.name).localeCompare(b.code || b.name)
    );
  }, [subjects, teachers]);

  const handleLinkClick = (url?: string, label?: string) => {
    if (!url) return;
    if (isPaymentBlocked(url) || (label && isPaymentActionText(label))) {
      onPaymentBlocked();
      return;
    }
    onOpenSafeLink(url);
  };

  const renderRefreshButton = () => (
    <button
      type="button"
      className="btn btn--ghost btn--sm"
      disabled={loading}
      onClick={onRefresh}
    >
      <RefreshCw size={14} className={loading ? 'spin' : ''} />
      {loading ? 'Refreshing...' : 'Refresh'}
    </button>
  );

  return (
    <div className="stack-md">
      <div
        ref={tabBarRef}
        className="segment-scroll"
        role="tablist"
        aria-label="Academics sections"
        data-no-swipe="true"
      >
        {sections.map((s) => {
          const active = section === s.id;
          return (
            <button
              key={s.id}
              ref={active ? activeTabRef : undefined}
              type="button"
              role="tab"
              aria-selected={active}
              className={`segment-pill${active ? ' is-active' : ''}`}
              onClick={() => setSection(s.id)}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Results & SGPA — Indigo → Sky */}
      {section === 'results' && (
        <div className="stack-md">
          {results?.semesters && results.semesters.length > 0 && onSelectResultSem && (
            <div className="segment-scroll" data-no-swipe="true">
              {results.semesters.map((s) => (
                <button
                  key={s.position}
                  type="button"
                  className={`segment-pill${results.semPosition === s.position ? ' is-active' : ''}`}
                  onClick={() => onSelectResultSem(s.position)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          {results && (
            <GlassCard as="section" tone="indigo-sky" hero interactive className="grid-2">
              <div>
                <div className="text-xs secondary">SGPA</div>
                <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800 }}>
                  {results.sgpa !== null ? results.sgpa.toFixed(2) : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs secondary">CGPA</div>
                <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 800 }}>
                  {results.cgpa !== null ? results.cgpa.toFixed(2) : '—'}
                </div>
              </div>
              {(results.earnedCredits !== null || results.totalCredits !== null) && (
                <div className="text-xs secondary" style={{ gridColumn: '1 / -1' }}>
                  Credits: {results.earnedCredits ?? '—'} / {results.totalCredits ?? '—'}
                  {results.semester ? ` • ${results.semester}` : ''}
                </div>
              )}
            </GlassCard>
          )}

          {results && results.subjects.length > 0 ? (
            <div className="grid-responsive">
              {results.subjects.map((sub, i) => (
                <GlassCard
                  key={`${sub.code}-${i}`}
                  as="article"
                  tone={i % 2 === 0 ? 'indigo-sky' : 'purple-violet'}
                  interactive
                  className="row-between"
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="title-md">{sub.name}</div>
                    <div className="text-xs secondary">
                      {[sub.code, sub.credits !== null ? `${sub.credits} credits` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  </div>
                  <div className="stack-sm" style={{ alignItems: 'flex-end', gap: 4 }}>
                    <span className="pill pill--accent">{sub.grade || '—'}</span>
                    {sub.status && <span className="text-xs secondary">{sub.status}</span>}
                  </div>
                </GlassCard>
              ))}
            </div>
          ) : loading ? (
            <GlassCard tone="indigo-sky">
              <div className="skeleton-bar" style={{ width: '65%' }} />
            </GlassCard>
          ) : (
            <GlassCard tone="indigo-sky" className="empty-state">
              <span className="card-accent-icon">
                <GraduationCap size={20} />
              </span>
              <p className="text-sm secondary">
                {resultsUnsupported
                  ? 'University results are not exposed by this college portal.'
                  : 'No university results published yet.'}
              </p>
              {!resultsUnsupported && renderRefreshButton()}
            </GlassCard>
          )}
        </div>
      )}

      {/* Assessments: Series / Module Tests / Internals — Amber-Orange */}
      {section === 'internals' && (
        <div className="stack-md">
          {(evaluations?.seriesExams || []).length > 0 && (
            <div className="stack-sm">
              <h3 className="title-md">Series Exams</h3>
              <div className="grid-responsive">
                {evaluations!.seriesExams.map((ex, i) => (
                  <GlassCard
                    key={ex.id}
                    as="article"
                    tone={i % 2 === 0 ? 'amber-orange' : 'sunset-rose'}
                    interactive
                    className="row-between"
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="title-md">{ex.subject}</div>
                      <div className="text-xs secondary">
                        {[ex.title, ex.date].filter(Boolean).join(' • ')}
                      </div>
                    </div>
                    <span className="pill pill--warn">
                      {ex.mark ?? '—'}
                      {ex.maxMark !== null ? ` / ${ex.maxMark}` : ''}
                    </span>
                  </GlassCard>
                ))}
              </div>
            </div>
          )}

          {internalMarks.length > 0 && (
            <div className="stack-sm">
              <h3 className="title-md">Internal Marks</h3>
              <div className="grid-responsive">
                {internalMarks.map((m, i) => (
                  <GlassCard
                    key={`${m.code}-${i}`}
                    as="article"
                    tone={i % 2 === 0 ? 'amber-orange' : 'emerald-teal'}
                    interactive
                    className="row-between"
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="title-md">{m.name}</div>
                      <div className="text-xs secondary">
                        {[m.code, m.type].filter(Boolean).join(' • ')}
                      </div>
                    </div>
                    <span className="pill pill--safe">
                      {m.mark ?? '—'}
                      {m.maxMark !== null ? ` / ${m.maxMark}` : ''}
                    </span>
                  </GlassCard>
                ))}
              </div>
            </div>
          )}

          {(evaluations?.moduleTests || []).length > 0 && (
            <div className="stack-sm">
              <h3 className="title-md">Module Tests</h3>
              <div className="grid-responsive">
                {evaluations!.moduleTests.map((mt) => (
                  <GlassCard
                    key={mt.id}
                    as="article"
                    tone="sunset-rose"
                    interactive
                    className="row-between"
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="title-md">{mt.subject}</div>
                      <div className="text-xs secondary">{mt.title}</div>
                    </div>
                    <span className="pill">
                      {mt.mark ?? '—'}
                      {mt.maxMark !== null ? ` / ${mt.maxMark}` : ''}
                    </span>
                  </GlassCard>
                ))}
              </div>
            </div>
          )}

          {!loading &&
            (evaluations?.seriesExams || []).length === 0 &&
            internalMarks.length === 0 &&
            (evaluations?.moduleTests || []).length === 0 && (
              <GlassCard tone="amber-orange" className="empty-state">
                <span className="card-accent-icon">
                  <FileText size={20} />
                </span>
                <p className="text-sm secondary">
                  {evalsUnsupported
                    ? 'Assessments are not exposed by this college portal.'
                    : 'No series exams or internal marks published yet.'}
                </p>
                {!evalsUnsupported && renderRefreshButton()}
              </GlassCard>
            )}
        </div>
      )}

      {/* Assignments / Homeworks / Tutorials — Sky → Cyan */}
      {section === 'assignments' && (
        <div className="grid-responsive">
          {(evaluations?.assignments || []).map((a, i) => (
            <GlassCard
              key={a.id}
              as="article"
              tone={i % 2 === 0 ? 'sky-cyan' : 'cyan-cobalt'}
              interactive
              className="stack-sm"
              style={{ gap: 6 }}
            >
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <h3 className="title-md">{a.title}</h3>
                {a.status && (
                  <span
                    className={`pill ${
                      /submit|complet|grad/i.test(a.status) ? 'pill--safe' : 'pill--warn'
                    }`}
                  >
                    {a.status}
                  </span>
                )}
              </div>
              <p className="text-xs secondary">
                {a.subject}
                {a.lastDate ? ` • Due ${a.lastDate}` : ''}
              </p>
              {a.details && <p className="text-xs secondary">{a.details}</p>}
              {a.url && !isPaymentBlocked(a.url) && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => handleLinkClick(a.url, a.title)}
                >
                  <ExternalLink size={14} /> Open Attachment
                </button>
              )}
            </GlassCard>
          ))}
          {!loading && (evaluations?.assignments || []).length === 0 && (
            <GlassCard tone="sky-cyan" className="empty-state">
              <span className="card-accent-icon">
                <FileText size={20} />
              </span>
              <p className="text-sm secondary">No assignments found for this semester.</p>
              {renderRefreshButton()}
            </GlassCard>
          )}
        </div>
      )}

      {/* Study Materials — Purple → Violet */}
      {section === 'materials' && (
        <div className="grid-responsive">
          {materials.map((m, i) => (
            <GlassCard
              key={m.id}
              as="article"
              tone={i % 2 === 0 ? 'purple-violet' : 'violet-magenta'}
              interactive
              className="stack-sm"
              style={{ gap: 6 }}
            >
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <h3 className="title-md">{m.title}</h3>
                {m.module && <span className="pill">Mod {m.module}</span>}
              </div>
              <p className="text-xs secondary">
                {[m.subject, m.teacher, m.addedOn].filter(Boolean).join(' • ')}
              </p>
              {m.details && <p className="text-xs secondary">{m.details}</p>}
              {m.link && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => handleLinkClick(m.link, m.title)}
                >
                  <ExternalLink size={14} /> Open Material
                </button>
              )}
            </GlassCard>
          ))}
          {!loading && materials.length === 0 && (
            <GlassCard tone="purple-violet" className="empty-state">
              <span className="card-accent-icon">
                <BookOpen size={20} />
              </span>
              <p className="text-sm secondary">
                {materialsUnsupported
                  ? 'Study materials are not exposed by this college portal.'
                  : 'No study materials uploaded yet.'}
              </p>
              {!materialsUnsupported && renderRefreshButton()}
            </GlassCard>
          )}
        </div>
      )}

      {/* Courses / Subjects (Derived strictly from real /attendancebysubject & /teachers API data) */}
      {section === 'courses' && (
        <div className="stack-md">
          {courseList.length > 0 ? (
            <div className="grid-responsive">
              {courseList.map((course, i) => (
                <GlassCard
                  key={course.key}
                  as="article"
                  tone={i % 2 === 0 ? 'cyan-cobalt' : 'teal-emerald'}
                  interactive
                  className="stack-sm"
                  style={{ gap: 6 }}
                >
                  <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <h3 className="title-md">{course.name}</h3>
                    {course.code && <span className="pill mono">{course.code}</span>}
                  </div>
                  {(course.type || course.splitTypes.length > 0) && (
                    <div className="row-wrap" style={{ gap: 6 }}>
                      {course.type && <span className="pill pill--accent">{course.type}</span>}
                      {course.splitTypes.map((st, si) => (
                        <span key={si} className="pill">
                          {st}
                        </span>
                      ))}
                    </div>
                  )}
                  {course.teacherName && (
                    <div className="row" style={{ gap: 6 }}>
                      <User size={13} style={{ opacity: 0.72, flexShrink: 0 }} />
                      <span className="text-xs secondary">
                        {course.teacherName}
                        {course.designation ? ` • ${course.designation}` : ''}
                      </span>
                    </div>
                  )}
                  {(course.teacherEmail || course.teacherPhone) && (
                    <div className="row-wrap" style={{ gap: 10 }}>
                      {course.teacherEmail && (
                        <span className="row text-xs muted" style={{ gap: 4 }}>
                          <Mail size={12} /> {course.teacherEmail}
                        </span>
                      )}
                      {course.teacherPhone && (
                        <span className="row text-xs muted" style={{ gap: 4 }}>
                          <Phone size={12} /> {course.teacherPhone}
                        </span>
                      )}
                    </div>
                  )}
                </GlassCard>
              ))}
            </div>
          ) : loading ? (
            <GlassCard tone="cyan-cobalt">
              <div className="skeleton-bar" style={{ width: '65%' }} />
            </GlassCard>
          ) : (
            <GlassCard tone="cyan-cobalt" className="empty-state">
              <span className="card-accent-icon">
                <Library size={20} />
              </span>
              <p className="text-sm secondary">
                No courses listed yet for this semester.
              </p>
              {renderRefreshButton()}
            </GlassCard>
          )}
        </div>
      )}

      {/* Surveys — Pink → Rose */}
      {section === 'surveys' && (
        <div className="stack-md">
          <GlassCard as="section" tone="pink-rose" hero interactive className="stack-sm">
            <div className="row" style={{ gap: 8 }}>
              <span className="card-accent-icon" style={{ width: 34, height: 34 }}>
                <ClipboardCheck size={17} />
              </span>
              <h3 className="title-md">In-App Survey Helper</h3>
            </div>
            <p className="text-xs secondary">
              Opens your college&apos;s official HTTPS survey portal inside an isolated native
              Android WebView with a frosted <strong>Manual / Quick Fill</strong> bar, dynamic
              rating detection, amber warnings for reversed questions, and mandatory manual{' '}
              <strong>Confirm &amp; Submit</strong>. Payment links are blocked inside the WebView.
            </p>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--primary"
                style={{ width: 'auto', flex: '1 1 180px' }}
                onClick={() => onOpenSurvey('spa')}
              >
                Open Web Portal Surveys
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                style={{ flex: '1 1 150px' }}
                onClick={() => onOpenSurvey('classic')}
              >
                Classic /survey/ Page
              </button>
            </div>
          </GlassCard>

          <div className="grid-responsive">
            {surveys.map((s) => (
              <GlassCard
                key={s.id}
                as="article"
                tone={s.isPending ? 'amber-orange' : 'pink-rose'}
                interactive
                className="stack-sm"
                style={{ gap: 6 }}
              >
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <h3 className="title-md">{s.name}</h3>
                  <span className={`pill ${s.isPending ? 'pill--warn' : 'pill--safe'}`}>
                    {s.status || (s.isPending ? 'Pending' : 'Done')}
                  </span>
                </div>
                <p className="text-xs secondary">
                  {[s.subject, s.teacherNames, s.deadline ? `Due ${s.deadline}` : '']
                    .filter(Boolean)
                    .join(' • ')}
                </p>
                {s.isOpen && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => onOpenSurvey(s.portalUrl ? 'classic' : 'spa', s)}
                  >
                    Open in Survey Helper
                  </button>
                )}
              </GlassCard>
            ))}
          </div>

          {!loading && surveys.length === 0 && (
            <GlassCard tone="pink-rose" className="empty-state">
              <p className="text-sm secondary">
                No surveys listed via API right now. You can still launch the portal above.
              </p>
            </GlassCard>
          )}
        </div>
      )}

      {/* Exams & Hall Tickets — Fuchsia → Indigo (Strictly View-Only) */}
      {section === 'exams' && (
        <div className="stack-md">
          <div className="banner-warn">
            <ShieldAlert size={16} color="var(--warn)" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Exam schedules &amp; hall tickets are strictly view-only. Any exam fee-payment links
              are blocked in this unofficial client.
            </span>
          </div>

          {hallTickets.length > 0 && (
            <div className="stack-sm">
              <h3 className="title-md">Hall Tickets &amp; University Exams</h3>
              <div className="grid-responsive">
                {hallTickets.map((ht) => {
                  const blocked = Boolean(ht.downloadUrl && isPaymentBlocked(ht.downloadUrl));
                  return (
                    <GlassCard
                      key={ht.id}
                      as="article"
                      tone="fuchsia-indigo"
                      interactive
                      className="stack-sm"
                      style={{ gap: 6 }}
                    >
                      <div className="row-between">
                        <div className="row" style={{ gap: 8 }}>
                          <span className="card-accent-icon" style={{ width: 34, height: 34 }}>
                            <Ticket size={16} />
                          </span>
                          <h3 className="title-md">{ht.examName}</h3>
                        </div>
                        {ht.status && <span className="pill">{ht.status}</span>}
                      </div>
                      <p className="text-xs secondary">
                        {[ht.semester, ht.date, ht.venue].filter(Boolean).join(' • ')}
                      </p>
                      {ht.downloadUrl && !blocked && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          style={{ alignSelf: 'flex-start' }}
                          onClick={() => handleLinkClick(ht.downloadUrl, ht.examName)}
                        >
                          <ExternalLink size={14} /> View Hall Ticket
                        </button>
                      )}
                    </GlassCard>
                  );
                })}
              </div>
            </div>
          )}

          {(evaluations?.seriesExams || []).filter((e) => e.date).length > 0 && (
            <div className="stack-sm">
              <h3 className="title-md">Scheduled Series Exams</h3>
              <div className="grid-responsive">
                {evaluations!.seriesExams
                  .filter((e) => e.date)
                  .map((ex) => (
                    <GlassCard
                      key={`sched-${ex.id}`}
                      as="article"
                      tone="pink-rose"
                      interactive
                      className="row-between"
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="title-md">{ex.subject}</div>
                        <div className="text-xs secondary">
                          {[ex.title, ex.subjectCode].filter(Boolean).join(' • ')}
                        </div>
                      </div>
                      {ex.date && <span className="pill pill--accent">{ex.date}</span>}
                    </GlassCard>
                  ))}
              </div>
            </div>
          )}

          {!loading &&
            hallTickets.length === 0 &&
            (evaluations?.seriesExams || []).filter((e) => e.date).length === 0 && (
              <GlassCard tone="fuchsia-indigo" className="empty-state">
                <span className="card-accent-icon">
                  <CalendarRange size={20} />
                </span>
                <p className="text-sm secondary">
                  {hallTicketsUnsupported
                    ? 'No exam schedules published by this college portal yet.'
                    : 'No exams published yet.'}
                </p>
                {renderRefreshButton()}
              </GlassCard>
            )}
        </div>
      )}
    </div>
  );
}
