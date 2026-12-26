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
  const safeStroke = Number.isFinite(strokeWidth) && strokeWidth > 0 ? Math.min(20, strokeWidth) : 8;
  const clamped = hasData && Number.isFinite(percent)
    ? Math.max(0, Math.min(100, percent))
    : 0;
  const radius = Math.max(1, (100 - safeStroke) / 2);
  const circumference = 2 * Math.PI * radius;
  const rawOffset = circumference - (clamped / 100) * circumference;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(circumference, rawOffset)) : circumference;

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
          strokeWidth={safeStroke}
        />
        {hasData && (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={safeStroke}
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
