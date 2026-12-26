import {
  Award,
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  FileWarning,
  GlobeLock,
  Info,
  LockKeyhole,
  LogOut,
  Moon,
  ReceiptText,
  ShieldAlert,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { GlassCard } from './GlassCard';
import { AllowedDomainsPanel } from './Modals';
import { isPaymentActionText, isPaymentBlocked } from '../config/security';
import { formatVersionLabel } from '../utils/appVersion';
import { formatCurrencyInr } from '../utils/format';
import type {
  ActivityPointsData,
  CircularItem,
  FeesData,
  MoreSection,
  NoticeItem,
  RequestRecord,
  SessionMeta,
  StudentProfile,
  TeacherItem,
  ThemeMode,
} from '../types/etlab';

interface MoreViewProps {
  section: MoreSection;
  onChangeSection: (next: MoreSection) => void;
  onBackSection: () => void;
  profile: StudentProfile | null;
  teachers: TeacherItem[];
  session: SessionMeta;
  fees: FeesData | null;
  feesUnsupported: boolean;
  notices: NoticeItem[];
  circulars: CircularItem[];
  activity: ActivityPointsData | null;
  activityUnsupported: boolean;
  requests: {
    leaves: RequestRecord[];
    certificates: RequestRecord[];
    grievances: RequestRecord[];
    supported: { leaves: boolean; certificates: boolean; grievances: boolean };
  } | null;
  theme: ThemeMode;
  appVersion: string;
  appLockEnabled: boolean;
  hideInRecents: boolean;
  onToggleTheme: () => void;
  onToggleAppLock: (next: boolean) => void;
  onToggleHideRecents: (next: boolean) => void;
  onOpenPeriodTimings: () => void;
  onClearCache: () => void;
  onSignOut: () => void;
  onOpenSafeLink: (url: string) => void;
  onPaymentBlocked: () => void;
}

export function MoreView({
  section,
  onChangeSection,
  onBackSection,
  profile,
  teachers,
  session,
  fees,
  feesUnsupported,
  notices,
  circulars,
  activity,
  activityUnsupported,
  requests,
  theme,
  appVersion,
  appLockEnabled,
  hideInRecents,
  onToggleTheme,
  onToggleAppLock,
  onToggleHideRecents,
  onOpenPeriodTimings,
  onClearCache,
  onSignOut,
  onOpenSafeLink,
  onPaymentBlocked,
}: MoreViewProps) {
  const setSection = onChangeSection;

  const hasRequests = Boolean(
    requests &&
      (requests.supported.leaves ||
        requests.supported.certificates ||
        requests.supported.grievances)
  );

  const advisor =
    profile?.staffAdvisor ||
    teachers.find((t) => t.isStaffAdvisor) ||
    teachers.find((t) => t.isMentor) ||
    null;

  const openLinkSafely = (url?: string, label?: string) => {
    if (!url) return;
    if (isPaymentBlocked(url) || (label && isPaymentActionText(label))) {
      onPaymentBlocked();
      return;
    }
    onOpenSafeLink(url);
  };

  if (section !== 'menu') {
    const titleMap: Record<MoreSection, string> = {
      menu: 'More',
      fees: 'Accounts / Fees & Dues',
      notices: 'Notices & Circulars',
      activity: 'Activity Points',
      requests: 'Leave, Certificates & Grievance',
      profile: 'Student Profile',
      settings: 'Settings',
      about: 'About & Legal Disclaimer',
      network: 'Network Transparency',
    };

    return (
      <div className="stack-md">
        <div className="row" style={{ gap: 10 }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Back"
            onClick={onBackSection}
          >
            <ChevronLeft size={20} />
          </button>
          <h2 className="title-lg">{titleMap[section]}</h2>
        </div>

        {/* Accounts / Fees & Dues — Teal → Emerald (Strictly Read-Only, Payments/Top-up Blocked) */}
        {section === 'fees' && (
          <div className="stack-md">
            <div className="banner-warn">
              <ShieldAlert size={16} color="var(--warn)" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Strictly read-only. All online Pay, Recharge, Top-up, and checkout buttons or
                gateway redirects are removed and blocked for your security.
              </span>
            </div>

            {fees && (
              <>
                <GlassCard as="section" tone="teal-emerald" hero className="grid-2">
                  <div>
                    <div className="text-xs secondary">Total Fees</div>
                    <div className="title-lg">{formatCurrencyInr(fees.totalFee)}</div>
                  </div>
                  <div>
                    <div className="text-xs secondary">Total Paid</div>
                    <div className="title-lg safe-text">{formatCurrencyInr(fees.totalPaid)}</div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div className="text-xs secondary">Pending Balance</div>
                    <div
                      className={`title-xl ${fees.totalBalance > 0 ? 'warn-text' : 'safe-text'}`}
                    >
                      {formatCurrencyInr(fees.totalBalance)}
                    </div>
                  </div>
                </GlassCard>

                {fees.items.length > 0 && (
                  <div className="stack-sm">
                    <h3 className="title-md">Fee Breakdown</h3>
                    <div className="grid-responsive">
                      {fees.items.map((item) => (
                        <GlassCard
                          key={item.id}
                          as="article"
                          tone={item.balance > 0 ? 'amber-orange' : 'teal-emerald'}
                          interactive
                          className="stack-sm"
                          style={{ gap: 4 }}
                        >
                          <div className="row-between" style={{ alignItems: 'flex-start' }}>
                            <div style={{ minWidth: 0 }}>
                              <div className="title-md">{item.title}</div>
                              {item.group && <div className="text-xs secondary">{item.group}</div>}
                            </div>
                            <span
                              className={`pill ${item.balance > 0 ? 'pill--warn' : 'pill--safe'}`}
                            >
                              {item.status || (item.balance > 0 ? 'Due' : 'Paid')}
                            </span>
                          </div>
                          <div className="text-xs secondary">
                            Amount: {formatCurrencyInr(item.amount)} • Paid:{' '}
                            {formatCurrencyInr(item.paid)} • Balance:{' '}
                            {formatCurrencyInr(item.balance)}
                          </div>
                          {item.dueDate && (
                            <div className="text-xs muted">Due date: {item.dueDate}</div>
                          )}
                        </GlassCard>
                      ))}
                    </div>
                  </div>
                )}

                {fees.receipts.length > 0 && (
                  <div className="stack-sm">
                    <h3 className="title-md">Receipts &amp; Payment History</h3>
                    <div className="grid-responsive">
                      {fees.receipts.map((r) => (
                        <GlassCard key={r.id} as="article" tone="emerald-teal" interactive className="row-between">
                          <div style={{ minWidth: 0 }}>
                            <div className="title-md">{r.title || 'Payment Receipt'}</div>
                            <div className="text-xs secondary">
                              {[r.receiptNo, r.date, r.mode].filter(Boolean).join(' • ')}
                            </div>
                          </div>
                          <span className="pill pill--safe">{formatCurrencyInr(r.amount)}</span>
                        </GlassCard>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {!fees && (
              <GlassCard tone="teal-emerald" className="empty-state">
                <span className="card-accent-icon"><ReceiptText size={20} /></span>
                <p className="text-sm secondary">No fee or due records returned for this account.</p>
              </GlassCard>
            )}
          </div>
        )}

        {/* Notices & Circulars — Sunset Amber → Rose */}
        {section === 'notices' && (
          <div className="stack-md">
            {notices.length > 0 && (
              <div className="stack-sm">
                <h3 className="title-md">Notices</h3>
                {notices.map((n) => (
                  <GlassCard key={n.id} as="article" tone="sunset-rose" interactive className="stack-sm" style={{ gap: 5 }}>
                    <div className="title-md">{n.title}</div>
                    {(n.date || n.postedBy) && (
                      <div className="text-xs secondary">
                        {[n.date, n.postedBy].filter(Boolean).join(' • ')}
                      </div>
                    )}
                    {n.content && <p className="text-xs secondary">{n.content}</p>}
                    {n.url && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => openLinkSafely(n.url, n.title)}
                      >
                        Open Notice Link
                      </button>
                    )}
                  </GlassCard>
                ))}
              </div>
            )}

            {circulars.length > 0 && (
              <div className="stack-sm">
                <h3 className="title-md">Circulars</h3>
                {circulars.map((c) => (
                  <GlassCard key={c.id} as="article" tone="amber-orange" interactive className="stack-sm" style={{ gap: 5 }}>
                    <div className="title-md">{c.title}</div>
                    {c.date && <div className="text-xs secondary">{c.date}</div>}
                    {c.description && <p className="text-xs secondary">{c.description}</p>}
                    {c.url && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => openLinkSafely(c.url, c.title)}
                      >
                        Open Circular
                      </button>
                    )}
                  </GlassCard>
                ))}
              </div>
            )}

            {notices.length === 0 && circulars.length === 0 && (
              <GlassCard tone="sunset-rose" className="empty-state">
                <span className="card-accent-icon"><Bell size={20} /></span>
                <p className="text-sm secondary">No notices or circulars available.</p>
              </GlassCard>
            )}
          </div>
        )}

        {/* Activity Points — Pink → Rose */}
        {section === 'activity' && (
          <div className="stack-md">
            <GlassCard as="section" tone="pink-rose" hero interactive>
              <div className="text-xs secondary">Total Activity Points Awarded</div>
              <div className="title-xl" style={{ fontSize: 'var(--text-2xl)' }}>
                {activity?.totalPointsAwarded ?? 0}
              </div>
            </GlassCard>
            <div className="grid-responsive">
              {(activity?.awarded || []).map((a) => (
                <GlassCard key={a.id} as="article" tone="fuchsia-indigo" interactive className="row-between">
                  <div style={{ minWidth: 0 }}>
                    <div className="title-md">{a.name}</div>
                    <div className="text-xs secondary">
                      {[a.category, a.semester, a.date].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                  <span className="pill pill--accent">{a.points} pts</span>
                </GlassCard>
              ))}
            </div>
            {(activity?.awarded || []).length === 0 && (
              <GlassCard tone="pink-rose" className="empty-state">
                <span className="card-accent-icon"><Award size={20} /></span>
                <p className="text-sm secondary">No awarded activity records found.</p>
              </GlassCard>
            )}
          </div>
        )}

        {/* Leave / Certificates / Grievance */}
        {section === 'requests' && requests && (
          <div className="stack-md">
            {[
              { key: 'leaves', title: 'Leave Requests', tone: 'emerald-teal' as const, items: requests.leaves, ok: requests.supported.leaves },
              { key: 'certificates', title: 'Certificates', tone: 'purple-violet' as const, items: requests.certificates, ok: requests.supported.certificates },
              { key: 'grievances', title: 'Grievances', tone: 'coral-red' as const, items: requests.grievances, ok: requests.supported.grievances },
            ]
              .filter((g) => g.ok)
              .map((group) => (
                <div key={group.key} className="stack-sm">
                  <h3 className="title-md">{group.title}</h3>
                  {group.items.length === 0 ? (
                    <GlassCard soft tone={group.tone} className="text-xs secondary">
                      No {group.title.toLowerCase()} submitted.
                    </GlassCard>
                  ) : (
                    group.items.map((item) => (
                      <GlassCard key={item.id} as="article" tone={group.tone} interactive className="stack-sm" style={{ gap: 4 }}>
                        <div className="row-between">
                          <span className="title-md">{item.title}</span>
                          {item.status && <span className="pill">{item.status}</span>}
                        </div>
                        {item.date && <span className="text-xs secondary">{item.date}</span>}
                        {item.details && <p className="text-xs secondary">{item.details}</p>}
                      </GlassCard>
                    ))
                  )}
                </div>
              ))}
          </div>
        )}

        {/* Profile — Violet → Magenta */}
        {section === 'profile' && (
          <div className="stack-md">
            <GlassCard as="section" tone="violet-magenta" hero interactive className="stack-sm">
              <div className="row" style={{ gap: 12 }}>
                <span className="card-accent-icon" style={{ width: 48, height: 48 }}>
                  <User size={22} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="title-lg">{profile?.name || session.studentName || session.username}</div>
                  <div className="text-xs secondary">{session.instituteName}</div>
                </div>
              </div>
              <hr className="divider" />
              {[
                ['User ID', session.username],
                ['Register No', profile?.registerNo],
                ['Admission No', profile?.admissionNo],
                ['Roll No', profile?.rollNo],
                ['Course', profile?.course],
                ['Department', profile?.department],
                ['Semester', profile?.currentSem ? String(profile.currentSem) : undefined],
                ['Email', profile?.email],
                ['Phone', profile?.phone],
              ]
                .filter((row): row is [string, string] => Boolean(row[1]))
                .map(([label, val]) => (
                  <div key={label} className="row-between">
                    <span className="text-xs secondary">{label}</span>
                    <span className="text-sm" style={{ fontWeight: 600, textAlign: 'right' }}>
                      {val}
                    </span>
                  </div>
                ))}
            </GlassCard>

            {advisor && (
              <GlassCard as="section" tone="indigo-slate" interactive className="stack-sm">
                <h3 className="title-md">Staff Advisor / Mentor</h3>
                <div className="text-sm" style={{ fontWeight: 650 }}>
                  {advisor.name}
                </div>
                {advisor.designation && <div className="text-xs secondary">{advisor.designation}</div>}
                {advisor.email && <div className="text-xs secondary">{advisor.email}</div>}
                {advisor.phone && <div className="text-xs secondary">{advisor.phone}</div>}
              </GlassCard>
            )}
          </div>
        )}

        {/* Settings — Distinct Colourful Glass Rows */}
        {section === 'settings' && (
          <div className="stack-sm">
            <div className="list-row card-tone--violet-magenta">
              <div className="list-row__main">
                <div className="list-row__icon">
                  {theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
                </div>
                <div>
                  <div className="list-row__title">
                    {theme === 'dark' ? 'Dark Frosted Glass' : 'Light Frosted Glass'}
                  </div>
                  <div className="list-row__desc">Theme preference persisted on device</div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label="Toggle dark frosted glass theme"
                className={`switch${theme === 'dark' ? ' is-on' : ''}`}
                onClick={onToggleTheme}
              >
                <span className="switch__thumb" />
              </button>
            </div>

            <div className="list-row card-tone--emerald-teal">
              <div className="list-row__main">
                <div className="list-row__icon">
                  <LockKeyhole size={18} />
                </div>
                <div>
                  <div className="list-row__title">Biometric App Lock</div>
                  <div className="list-row__desc">
                    Require fingerprint, face, or PIN on launch &amp; resume
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={appLockEnabled}
                aria-label="Toggle biometric app lock"
                className={`switch${appLockEnabled ? ' is-on' : ''}`}
                onClick={() => onToggleAppLock(!appLockEnabled)}
              >
                <span className="switch__thumb" />
              </button>
            </div>

            <div className="list-row card-tone--cyan-cobalt">
              <div className="list-row__main">
                <div className="list-row__icon">
                  <EyeOff size={18} />
                </div>
                <div>
                  <div className="list-row__title">Hide in Recents (FLAG_SECURE)</div>
                  <div className="list-row__desc">
                    Blur/hide app preview in Android recent apps switcher
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hideInRecents}
                aria-label="Toggle hide in recents privacy screen"
                className={`switch${hideInRecents ? ' is-on' : ''}`}
                onClick={() => onToggleHideRecents(!hideInRecents)}
              >
                <span className="switch__thumb" />
              </button>
            </div>

            <GlassCard as="button" tone="indigo-sky" onClick={onOpenPeriodTimings}>
              <div className="row-between">
                <div className="list-row__main">
                  <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                    <Clock size={17} />
                  </span>
                  <div>
                    <div className="list-row__title">Edit Period Timings</div>
                    <div className="list-row__desc">
                      Customize bell times for Home &amp; Timetable live indicators
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
              </div>
            </GlassCard>

            <GlassCard as="button" tone="amber-orange" onClick={onClearCache}>
              <div className="row-between">
                <div className="list-row__main">
                  <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                    <Trash2 size={17} />
                  </span>
                  <div>
                    <div className="list-row__title">Clear Local Cache</div>
                    <div className="list-row__desc">
                      Removes cached timetable, attendance, and directory data
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
              </div>
            </GlassCard>

            <GlassCard as="button" tone="sky-cyan" onClick={() => setSection('network')}>
              <div className="row-between">
                <div className="list-row__main">
                  <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                    <GlobeLock size={17} />
                  </span>
                  <div>
                    <div className="list-row__title">Network Transparency</div>
                    <div className="list-row__desc">Exact authorized EtLab HTTPS hosts</div>
                  </div>
                </div>
                <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
              </div>
            </GlassCard>

            <GlassCard as="button" tone="purple-violet" onClick={() => setSection('about')}>
              <div className="row-between">
                <div className="list-row__main">
                  <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                    <Info size={17} />
                  </span>
                  <div>
                    <div className="list-row__title">About &amp; Legal Disclaimer</div>
                    <div className="list-row__desc">
                      Non-affiliation statement &amp; trademark notice
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
              </div>
            </GlassCard>

            <button
              type="button"
              className="btn btn--danger-ghost"
              style={{ marginTop: 8 }}
              onClick={onSignOut}
            >
              <LogOut size={17} />
              Sign Out &amp; Wipe Session
            </button>
          </div>
        )}

        {/* Network Transparency */}
        {section === 'network' && (
          <div className="stack-md">
            <AllowedDomainsPanel extraDomains={session.instituteDomains} />
            <GlassCard as="section" tone="sky-cyan" className="stack-sm">
              <div className="title-md">Active Connection</div>
              <div className="text-xs secondary">
                API Host: <span className="mono">{session.apiOrigin}</span>
              </div>
              <div className="text-xs secondary">
                Web Portal Host: <span className="mono">{session.portalOrigin}</span>
              </div>
              <div className="text-xs secondary">
                College Tenant Header: <span className="mono">X-Institute-ID: {session.instituteId}</span>
              </div>
              <hr className="divider" />
              <p className="text-xs secondary">
                This application uses zero third-party proxies, zero cloud databases, and zero
                analytics or telemetry SDKs. Session tokens are encrypted locally via Android
                Keystore (AES-256).
              </p>
            </GlassCard>
          </div>
        )}

        {/* About & Legal / Disclaimer */}
        {section === 'about' && (
          <div className="stack-md">
            <GlassCard as="section" tone="purple-violet" hero className="stack-sm">
              <div className="row" style={{ gap: 8 }}>
                <span className="pill pill--unofficial">UNOFFICIAL CLIENT</span>
                <span className="pill">{formatVersionLabel(appVersion)}</span>
              </div>
              <h3 className="title-lg">Independent Non-Affiliation Statement</h3>
              <p className="text-sm secondary" style={{ lineHeight: 1.55 }}>
                <strong>Unofficial EtLab</strong> (<span className="mono">com.cypher.etclient</span>)
                is an independent, local-only student client created strictly for personal student
                convenience and compatibility with colleges running EtLab portals. It is{' '}
                <strong>NOT</strong> affiliated with, endorsed by, sponsored by, or supported by{' '}
                <strong>Etuwa Concepts Pvt Ltd</strong>, <strong>Etlab Infotech Private Limited</strong>,
                or any college or university.
              </p>
              <p className="text-sm secondary" style={{ lineHeight: 1.55 }}>
                &ldquo;EtLab&rdquo; and all related names, logos, and trademarks belong strictly to
                their respective owners and are referenced solely to describe portal compatibility.
                This app is provided &ldquo;as-is&rdquo; without warranty of any kind; use at your
                own discretion. Online payments are intentionally disabled for your security.
              </p>
            </GlassCard>

            <AllowedDomainsPanel extraDomains={session.instituteDomains} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="stack-sm">
      {!feesUnsupported && (
        <GlassCard as="button" tone="teal-emerald" onClick={() => setSection('fees')}>
          <div className="row-between">
            <div className="list-row__main">
              <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                <ReceiptText size={17} />
              </span>
              <div>
                <div className="list-row__title">Fees &amp; Dues (Read-Only)</div>
                <div className="list-row__desc">
                  {fees ? `Balance: ${formatCurrencyInr(fees.totalBalance)}` : 'Payments disabled'}
                </div>
              </div>
            </div>
            <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
          </div>
        </GlassCard>
      )}

      <GlassCard as="button" tone="sunset-rose" onClick={() => setSection('notices')}>
        <div className="row-between">
          <div className="list-row__main">
            <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
              <Bell size={17} />
            </span>
            <div>
              <div className="list-row__title">Notices &amp; Circulars</div>
              <div className="list-row__desc">
                {notices.length + circulars.length} items synced
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
        </div>
      </GlassCard>

      {!activityUnsupported && (
        <GlassCard as="button" tone="pink-rose" onClick={() => setSection('activity')}>
          <div className="row-between">
            <div className="list-row__main">
              <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                <Award size={17} />
              </span>
              <div>
                <div className="list-row__title">Activity Points</div>
                <div className="list-row__desc">
                  {activity ? `${activity.totalPointsAwarded} points awarded` : 'KTU / Activity summary'}
                </div>
              </div>
            </div>
            <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
          </div>
        </GlassCard>
      )}

      {hasRequests && (
        <GlassCard as="button" tone="amber-orange" onClick={() => setSection('requests')}>
          <div className="row-between">
            <div className="list-row__main">
              <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
                <FileWarning size={17} />
              </span>
              <div>
                <div className="list-row__title">Leave / Certificates / Grievance</div>
                <div className="list-row__desc">Status overview for supported modules</div>
              </div>
            </div>
            <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
          </div>
        </GlassCard>
      )}

      <GlassCard as="button" tone="violet-magenta" onClick={() => setSection('profile')}>
        <div className="row-between">
          <div className="list-row__main">
            <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
              <User size={17} />
            </span>
            <div>
              <div className="list-row__title">Profile</div>
              <div className="list-row__desc">Student details &amp; staff advisor</div>
            </div>
          </div>
          <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
        </div>
      </GlassCard>

      <GlassCard as="button" tone="cyan-cobalt" onClick={() => setSection('settings')}>
        <div className="row-between">
          <div className="list-row__main">
            <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
              <LockKeyhole size={17} />
            </span>
            <div>
              <div className="list-row__title">Settings</div>
              <div className="list-row__desc">
                Theme, App Lock, Hide in Recents, Cache, Legal
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
        </div>
      </GlassCard>

      <GlassCard as="button" tone="indigo-slate" onClick={() => setSection('about')}>
        <div className="row-between">
          <div className="list-row__main">
            <span className="card-accent-icon" style={{ width: 36, height: 36 }}>
              <Info size={17} />
            </span>
            <div>
              <div className="list-row__title">About &amp; Disclaimer</div>
              <div className="list-row__desc">Non-affiliation &amp; Network Transparency</div>
            </div>
          </div>
          <ChevronRight size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
        </div>
      </GlassCard>
    </div>
  );
}
