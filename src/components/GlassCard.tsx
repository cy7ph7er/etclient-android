import { useCallback, useEffect, useRef, useState } from 'react';

export type CardTone =
  | 'violet-magenta'
  | 'cyan-cobalt'
  | 'emerald-teal'
  | 'amber-orange'
  | 'coral-red'
  | 'indigo-slate'
  | 'sunset-rose'
  | 'indigo-sky'
  | 'sky-cyan'
  | 'purple-violet'
  | 'pink-rose'
  | 'teal-emerald'
  | 'slate-violet'
  | 'fuchsia-indigo';

interface RippleWave {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface BaseProps {
  tone?: CardTone;
  soft?: boolean;
  hero?: boolean;
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

type DivCardProps = BaseProps & {
  as?: 'div' | 'section' | 'article';
  onClick?: React.MouseEventHandler<HTMLElement>;
};

type ButtonCardProps = BaseProps & {
  as: 'button';
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  'aria-label'?: string;
};

export type GlassCardProps = DivCardProps | ButtonCardProps;

const CANCEL_MOVE_PX = 10;
const RIPPLE_MS = 540;

/**
 * Reusable colourful liquid-frosted glass card with tactile press squish,
 * point-origin liquid ripple glow, and rim flash.
 * - Cancels press/ripple gracefully if the gesture becomes a scroll or swipe (>10px).
 * - Automatically cleans up ripple DOM nodes after animation ends.
 * - Respects prefers-reduced-motion via CSS.
 */
export function GlassCard(props: GlassCardProps) {
  const {
    tone,
    soft = false,
    hero = false,
    interactive,
    className = '',
    style,
    children,
  } = props;

  const isButton = props.as === 'button';
  const hasClick = Boolean(props.onClick);
  const isInteractive = interactive ?? (isButton || hasClick);

  const [pressed, setPressed] = useState(false);
  const [ripples, setRipples] = useState<RippleWave[]>([]);
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  const clearPress = useCallback(() => {
    downPosRef.current = null;
    setPressed(false);
  }, []);

  useEffect(() => {
    const clearAll = () => {
      downPosRef.current = null;
      setPressed(false);
      setRipples([]);
    };
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', clearAll);
    return () => {
      window.removeEventListener('blur', clearAll);
      document.removeEventListener('visibilitychange', clearAll);
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  const spawnRipple = useCallback((el: HTMLElement, clientX: number, clientY: number) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const size = Math.max(rect.width, rect.height, 96);
    const id = nextIdRef.current++;
    // Strictly cap concurrent ripple DOM nodes to 2 per card
    setRipples((prev) => [...prev.slice(-1), { id, x, y, size }]);
    const timer = window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
      timersRef.current = timersRef.current.filter((t) => t !== timer);
    }, RIPPLE_MS);
    timersRef.current.push(timer);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (isButton && props.disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    downPosRef.current = { x: e.clientX, y: e.clientY };
    setPressed(true);
    spawnRipple(e.currentTarget, e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const start = downPosRef.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > CANCEL_MOVE_PX) {
      clearPress();
    }
  };

  const toneClass = tone ? `card-tone--${tone}` : '';
  const classes = [
    'glass-card',
    soft ? 'glass-card--soft' : '',
    hero ? 'glass-card--hero' : '',
    isInteractive ? 'glass-card--interactive' : '',
    pressed ? 'is-pressed' : '',
    toneClass,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span className="glass-ripple-layer" aria-hidden="true">
        {ripples.map((r) => (
          <span
            key={r.id}
            className="glass-ripple-wave"
            style={{
              left: `${r.x}px`,
              top: `${r.y}px`,
              width: `${r.size}px`,
              height: `${r.size}px`,
            }}
          />
        ))}
      </span>
      <div className="glass-card__content">{children}</div>
    </>
  );

  if (isButton) {
    return (
      <button
        type={props.type ?? 'button'}
        disabled={props.disabled}
        aria-label={props['aria-label']}
        className={classes}
        style={style}
        onClick={props.onClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={clearPress}
        onPointerCancel={clearPress}
        onPointerLeave={clearPress}
      >
        {content}
      </button>
    );
  }

  const Tag = props.as ?? 'div';
  return (
    <Tag
      className={classes}
      style={style}
      onClick={props.onClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
    >
      {content}
    </Tag>
  );
}
