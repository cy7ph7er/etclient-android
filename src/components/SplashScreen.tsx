import { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const leaveTimer = window.setTimeout(() => setLeaving(true), 1250);
    const doneTimer = window.setTimeout(() => onDone(), 1560);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div className={`splash-screen${leaving ? ' is-leaving' : ''}`} aria-live="polite">
      <div className="splash-ring-wrap">
        <div className="splash-shimmer-ring" />
        <BrandLogo size={82} className="splash-logo-anim" />
      </div>
      <div className="splash-title">Unofficial EtLab</div>
      <div className="splash-subtitle">Unofficial Client</div>
    </div>
  );
}
