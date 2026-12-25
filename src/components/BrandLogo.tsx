interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Original minimalist obsidian & liquid-silver monochrome prism logo.
 * Contains no blue fill, no "EtLab" wordmark, and no Etuwa Concepts / Etlab Infotech visuals.
 */
export function BrandLogo({ size = 56, className = '' }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 108 108"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Unofficial EtLab emblem"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <radialGradient id="ueObsBg" cx="30%" cy="20%" r="86%">
          <stop offset="0%" stopColor="#1c1c1c" />
          <stop offset="52%" stopColor="#080808" />
          <stop offset="100%" stopColor="#000000" />
        </radialGradient>
        <linearGradient id="ueObsTop" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#e5e5e5" stopOpacity="0.9" />
          <stop offset="48%" stopColor="#525252" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#1a1a1a" stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id="ueObsLeft" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2e2e2e" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#050505" stopOpacity="0.99" />
        </linearGradient>
        <linearGradient id="ueObsRight" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a3a3a3" stopOpacity="0.8" />
          <stop offset="52%" stopColor="#262626" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0.99" />
        </linearGradient>
        <linearGradient id="ueObsRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.54" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id="ueObsShine" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="65%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect
        x="6"
        y="6"
        width="96"
        height="96"
        rx="26"
        fill="url(#ueObsBg)"
        stroke="url(#ueObsRim)"
        strokeWidth="1.5"
      />
      <circle
        cx="54"
        cy="54"
        r="37"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.10"
        strokeWidth="1.1"
      />
      <polygon
        points="54,20 82,36 54,52 26,36"
        fill="url(#ueObsTop)"
        stroke="#ffffff"
        strokeOpacity="0.54"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points="26,36 54,52 54,84 26,68"
        fill="url(#ueObsLeft)"
        stroke="#d4d4d4"
        strokeOpacity="0.28"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points="82,36 54,52 54,84 82,68"
        fill="url(#ueObsRight)"
        stroke="#f5f5f5"
        strokeOpacity="0.38"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon points="54,31 70,40.5 54,50 38,40.5" fill="url(#ueObsShine)" />
      <path d="M54 52 L54 84" stroke="#ffffff" strokeOpacity="0.58" strokeWidth="1.2" />
      <path d="M40 60 L48 64.5" stroke="#ffffff" strokeOpacity="0.46" strokeWidth="2" strokeLinecap="round" />
      <path d="M68 60 L60 64.5" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M23 26 C35 14, 73 14, 85 26"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.34"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
