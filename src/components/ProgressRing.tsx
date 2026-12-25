interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  hasData?: boolean;
}

export function ProgressRing({
  percent,
  size = 76,
  strokeWidth = 8,
  label,
  hasData = true,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = (100 - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor = !hasData
    ? '#818cf8'
    : clamped >= 75
    ? '#10b981'
    : clamped >= 65
    ? '#f59e0b'
    : '#f43f5e';

  return (
    <div
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
      }}
      role="img"
      aria-label={label || (hasData ? `${clamped.toFixed(1)}% attendance` : 'No attendance data')}
    >
      <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="var(--ring-track)"
          strokeWidth={strokeWidth}
        />
        {hasData && (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        )}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: size < 68 ? '0.72rem' : '0.88rem',
          fontWeight: 800,
          letterSpacing: '-0.02em',
        }}
      >
        {hasData ? `${clamped.toFixed(clamped % 1 === 0 ? 0 : 1)}%` : '—'}
      </div>
    </div>
  );
}
