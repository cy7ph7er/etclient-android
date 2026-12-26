import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GlobeLock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  PAYMENT_BLOCKED_MESSAGE,
  SURVEY_QUICKFILL_DISCLAIMER,
  buildAllowedHostsList,
} from '../config/security';
import {
  DEFAULT_PERIOD_7,
  DEFAULT_PERIOD_TIMINGS,
  normalizePeriodTimings,
  parseTimeToMinutes,
} from '../utils/timetable';
import type { PeriodTimingsConfig } from '../types/etlab';

export function AllowedDomainsPanel({ extraDomains = [] }: { extraDomains?: string[] }) {
  const hosts = buildAllowedHostsList(extraDomains);
  return (
    <div className="glass-card glass-card--soft card-tone--sky-cyan stack-sm">
      <div className="row" style={{ gap: 8 }}>
        <GlobeLock size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
        <span className="text-xs" style={{ fontWeight: 700 }}>
          Authorized HTTPS Hosts Only
        </span>
      </div>
      <div className="row-wrap" style={{ gap: 6 }}>
        {hosts.map((host) => (
          <span key={host} className="pill mono" style={{ fontWeight: 600 }}>
            https://{host}
          </span>
        ))}
      </div>
      <p className="text-xs muted">
        Zero third-party proxies, zero cloud databases, zero analytics or crash SDKs. Every request
        leaves your device directly to official EtLab HTTPS servers.
      </p>
    </div>
  );
}

export function UnofficialNoticeModal({ onAccept }: { onAccept: () => void }) {
  const [showDomains, setShowDomains] = useState(false);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="notice-title">
      <div className="modal-card">
        <div className="row" style={{ gap: 10 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              background: 'var(--warn-soft)',
              border: '1px solid var(--warn-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--warn)',
              flexShrink: 0,
            }}
          >
            <AlertTriangle size={20} />
          </div>
          <div>
            <h2 id="notice-title" className="title-lg">
              Not the Official EtLab App
            </h2>
            <p className="text-xs muted">One-time first-launch notice</p>
          </div>
        </div>

        <p className="text-sm secondary" style={{ lineHeight: 1.55 }}>
          Unofficial EtLab is an independent, local-only student client built for compatibility with
          colleges running EtLab. It is NOT affiliated with, endorsed by, or supported by Etuwa
          Concepts Pvt Ltd, Etlab Infotech Private Limited, or any college or university. All data
          stays strictly on your device with no external servers or tracking. Online payments are
          intentionally disabled for your security. Use at your own discretion.
        </p>

        {showDomains && <AllowedDomainsPanel />}

        <div className="stack-sm">
          <button type="button" className="btn btn--primary" onClick={onAccept}>
            <CheckCircle2 size={17} />
            I Understand &amp; Continue
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setShowDomains((v) => !v)}
          >
            <GlobeLock size={16} />
            {showDomains ? 'Hide Allowed Domains' : 'View Allowed Domains'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PaymentBlockedModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="pay-block-title">
      <div className="modal-card">
        <div className="row-between">
          <div className="row" style={{ gap: 10 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                background: 'var(--danger-soft)',
                border: '1px solid var(--danger-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--danger)',
                flexShrink: 0,
              }}
            >
              <ShieldAlert size={20} />
            </div>
            <h2 id="pay-block-title" className="title-lg">
              Payments Disabled
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close warning">
            <X size={18} />
          </button>
        </div>

        <p className="text-sm secondary" style={{ lineHeight: 1.55 }}>
          {PAYMENT_BLOCKED_MESSAGE}
        </p>

        <button type="button" className="btn btn--primary" onClick={onClose}>
          Understood
        </button>
      </div>
    </div>
  );
}

export function SurveyQuickFillDisclaimerModal({
  onContinue,
  onCancel,
}: {
  onContinue: (dismissForSession: boolean) => void;
  onCancel: () => void;
}) {
  const [dismissForSession, setDismissForSession] = useState(true);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="qf-disc-title">
      <div className="modal-card">
        <div className="row-between">
          <h2 id="qf-disc-title" className="title-lg">
            Quick Fill Notice
          </h2>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Cancel">
            <X size={18} />
          </button>
        </div>

        <p className="text-sm secondary" style={{ lineHeight: 1.55 }}>
          {SURVEY_QUICKFILL_DISCLAIMER}
        </p>

        <label
          className="row"
          style={{
            gap: 10,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--glass-bg-soft)',
            border: '1px solid var(--glass-border-subtle)',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={dismissForSession}
            onChange={(e) => setDismissForSession(e.target.checked)}
            style={{ width: 18, height: 18 }}
          />
          <span className="text-xs secondary">Don&apos;t show again for this session</span>
        </label>

        <div className="stack-sm">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => onContinue(dismissForSession)}
          >
            Continue to Survey
          </button>
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function PeriodTimingsModal({
  timings,
  portalHasPeriod7,
  onSave,
  onReset,
  onClose,
}: {
  timings: PeriodTimingsConfig;
  portalHasPeriod7: boolean;
  onSave: (next: PeriodTimingsConfig) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [draftPeriods, setDraftPeriods] = useState<Record<number, { start: string; end: string }>>(
    () => {
      const normalized = normalizePeriodTimings(timings);
      const copy: Record<number, { start: string; end: string }> = {};
      for (const [k, v] of Object.entries(normalized.periods)) {
        copy[Number(k)] = { start: v.start, end: v.end };
      }
      if (portalHasPeriod7 && !copy[7]) {
        copy[7] = { ...DEFAULT_PERIOD_7 };
      }
      return copy;
    }
  );
  const [draftLunch, setDraftLunch] = useState<{ start: string; end: string }>(() => {
    const normalized = normalizePeriodTimings(timings);
    return { start: normalized.lunch.start, end: normalized.lunch.end };
  });
  const [showP7, setShowP7] = useState<boolean>(
    () => Boolean(timings.showPeriod7 || timings.periods[7] || portalHasPeriod7)
  );
  const [error, setError] = useState<string | null>(null);

  const updatePeriod = (hour: number, field: 'start' | 'end', value: string) => {
    setError(null);
    setDraftPeriods((prev) => ({
      ...prev,
      [hour]: {
        start: prev[hour]?.start ?? DEFAULT_PERIOD_7.start,
        end: prev[hour]?.end ?? DEFAULT_PERIOD_7.end,
        [field]: value,
      },
    }));
  };

  const handleTogglePeriod7 = () => {
    setError(null);
    if (showP7) {
      setShowP7(false);
    } else {
      setDraftPeriods((prev) => ({
        ...prev,
        7: prev[7] || { ...DEFAULT_PERIOD_7 },
      }));
      setShowP7(true);
    }
  };

  const handleReset = () => {
    setError(null);
    const fresh = normalizePeriodTimings(DEFAULT_PERIOD_TIMINGS);
    const copy: Record<number, { start: string; end: string }> = {};
    for (const [k, v] of Object.entries(fresh.periods)) {
      copy[Number(k)] = { start: v.start, end: v.end };
    }
    setDraftPeriods(copy);
    setDraftLunch({ ...fresh.lunch });
    setShowP7(false);
    onReset();
  };

  const handleSave = () => {
    const requiredHours = showP7 ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
    const cleanPeriods: Record<number, { start: string; end: string }> = {};
    for (const h of requiredHours) {
      const range = draftPeriods[h];
      const s = parseTimeToMinutes(range?.start);
      const e = parseTimeToMinutes(range?.end);
      if (s === null || e === null) {
        setError(`Please enter valid start and end times for Period ${h}.`);
        return;
      }
      if (s >= e) {
        setError(`Period ${h} end time must be after its start time.`);
        return;
      }
      cleanPeriods[h] = { start: range.start.trim(), end: range.end.trim() };
    }
    const ls = parseTimeToMinutes(draftLunch.start);
    const le = parseTimeToMinutes(draftLunch.end);
    if (ls === null || le === null || ls >= le) {
      setError('Lunch Break end time must be after its start time.');
      return;
    }

    onSave({
      periods: cleanPeriods,
      lunch: { start: draftLunch.start.trim(), end: draftLunch.end.trim() },
      showPeriod7: showP7,
    });
  };

  const renderPeriodRow = (hour: number) => {
    const range = draftPeriods[hour] || DEFAULT_PERIOD_7;
    return (
      <div key={hour} className="timing-row">
        <div className="timing-row__label-wrap">
          <span className="timing-row__badge">P{hour}</span>
          <span className="timing-row__label">Period {hour}</span>
          {hour === 7 && !portalHasPeriod7 && (
            <button
              type="button"
              className="timing-remove-btn"
              aria-label="Remove Period 7"
              onClick={handleTogglePeriod7}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
        <div className="timing-row__inputs">
          <input
            type="time"
            className="timing-input"
            aria-label={`Period ${hour} start time`}
            value={range.start}
            onChange={(e) => updatePeriod(hour, 'start', e.target.value)}
          />
          <span className="timing-row__sep">to</span>
          <input
            type="time"
            className="timing-input"
            aria-label={`Period ${hour} end time`}
            value={range.end}
            onChange={(e) => updatePeriod(hour, 'end', e.target.value)}
          />
        </div>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop modal-backdrop--sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="period-timings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card--sheet">
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
            <div className="timing-modal-icon">
              <Clock size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 id="period-timings-title" className="title-lg">
                Edit Period Timings
              </h2>
              <p className="text-xs secondary" style={{ marginTop: 2 }}>
                Customize your college period start &amp; end times. Changes update the live
                indicator on both Home and Timetable.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close Edit Period Timings"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="timing-list">
          {[1, 2, 3].map(renderPeriodRow)}

          <div className="timing-row timing-row--lunch">
            <div className="timing-row__label-wrap">
              <span className="timing-row__badge timing-row__badge--lunch">LB</span>
              <span className="timing-row__label">Lunch Break</span>
            </div>
            <div className="timing-row__inputs">
              <input
                type="time"
                className="timing-input"
                aria-label="Lunch Break start time"
                value={draftLunch.start}
                onChange={(e) => {
                  setError(null);
                  setDraftLunch((prev) => ({ ...prev, start: e.target.value }));
                }}
              />
              <span className="timing-row__sep">to</span>
              <input
                type="time"
                className="timing-input"
                aria-label="Lunch Break end time"
                value={draftLunch.end}
                onChange={(e) => {
                  setError(null);
                  setDraftLunch((prev) => ({ ...prev, end: e.target.value }));
                }}
              />
            </div>
          </div>

          {[4, 5, 6].map(renderPeriodRow)}

          {showP7 ? (
            renderPeriodRow(7)
          ) : (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              style={{ alignSelf: 'flex-start', marginTop: 2 }}
              onClick={handleTogglePeriod7}
            >
              <Plus size={14} /> Add Period 7
            </button>
          )}
        </div>

        {error && (
          <div className="banner-warn" style={{ padding: '10px 12px' }}>
            <AlertTriangle size={15} color="var(--warn)" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <div className="timing-actions">
          <button type="button" className="btn btn--ghost" onClick={handleReset}>
            <RotateCcw size={15} />
            Reset Defaults
          </button>
          <button type="button" className="btn btn--primary" onClick={handleSave}>
            Save Timings
          </button>
        </div>
      </div>
    </div>
  );
}
