import { Fingerprint, LockKeyhole, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface AppLockOverlayProps {
  error: string | null;
  onUnlock: () => void;
  onSignOut: () => void;
}

export function AppLockOverlay({ error, onUnlock, onSignOut }: AppLockOverlayProps) {
  return (
    <div className="auth-screen">
      <div className="glass-card auth-card card-tone--indigo-slate glass-card--hero" style={{ textAlign: 'center', alignItems: 'center' }}>
        <BrandLogo size={64} />
        <div className="pill pill--accent">
          <LockKeyhole size={12} />
          App Locked
        </div>
        <div className="stack-sm" style={{ alignItems: 'center' }}>
          <h1 className="title-xl">Unofficial EtLab</h1>
          <p className="text-sm muted">
            Unlock with your fingerprint, face, or device PIN/pattern to view your local session.
          </p>
        </div>

        {error && (
          <div className="banner-warn" style={{ width: '100%', textAlign: 'left' }}>
            <span>{error}</span>
          </div>
        )}

        <div className="stack-sm" style={{ width: '100%' }}>
          <button type="button" className="btn btn--primary" onClick={onUnlock}>
            <Fingerprint size={18} />
            Unlock Now
          </button>
          <button type="button" className="btn btn--ghost" onClick={onSignOut}>
            <LogOut size={16} />
            Sign Out &amp; Clear Data
          </button>
        </div>
      </div>
    </div>
  );
}
