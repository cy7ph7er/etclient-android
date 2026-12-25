import { useState } from 'react';
import { AlertTriangle, CheckCircle2, GlobeLock, ShieldAlert, X } from 'lucide-react';
import {
  PAYMENT_BLOCKED_MESSAGE,
  SURVEY_QUICKFILL_DISCLAIMER,
  buildAllowedHostsList,
} from '../config/security';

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
