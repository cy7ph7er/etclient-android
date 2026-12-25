import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, CalendarClock, CheckSquare, Home, Menu } from 'lucide-react';
import type { TabId } from '../types/etlab';

export const NAV_ITEMS: ReadonlyArray<{
  id: TabId;
  label: string;
  Icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'attendance', label: 'Attendance', Icon: CheckSquare },
  { id: 'timetable', label: 'Timetable', Icon: CalendarClock },
  { id: 'academics', label: 'Academics', Icon: BookOpen },
  { id: 'more', label: 'More', Icon: Menu },
];

interface LiquidBottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  /** Optional live fractional tab index (0..4) driven by horizontal content swipe */
  externalProgress?: number | null;
}

/**
 * Floating neutral liquid-glass bottom navigation bar featuring ONE shared
 * water-droplet indicator behind the 5 transparent tab buttons.
 * - Dynamic slot measurement via ResizeObserver (no drift across widths/orientations)
 * - Tap-to-slide with spring overshoot + stretch/squish
 * - Pointer drag/slide across the bar for both mouse & touch
 * - Syncs in real time with horizontal content swipe via `externalProgress`
 */
export function LiquidBottomNav({
  activeTab,
  onSelectTab,
  externalProgress = null,
}: LiquidBottomNavProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  const [slotWidth, setSlotWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [stretchX, setStretchX] = useState(1);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab)
  );
  const prevActiveRef = useRef(activeIndex);

  // Measure track & slot width dynamically via ResizeObserver
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setSlotWidth(w / NAV_ITEMS.length);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Tap-driven stretch & squish settle
  useEffect(() => {
    const prev = prevActiveRef.current;
    prevActiveRef.current = activeIndex;
    if (isDraggingRef.current || externalProgress !== null) return;
    const dist = Math.abs(activeIndex - prev);
    if (dist > 0) {
      const peak = Math.min(1.18, 1.10 + dist * 0.025);
      setStretchX(peak);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        setStretchX(0.95);
        settleTimerRef.current = window.setTimeout(() => {
          setStretchX(1);
        }, 120);
      }, 170);
    }
  }, [activeIndex, externalProgress]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const positionFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return activeIndex;
    const rect = el.getBoundingClientRect();
    const sw = Math.max(1, rect.width / NAV_ITEMS.length);
    const raw = (clientX - rect.left) / sw - 0.5;
    return Math.max(0, Math.min(NAV_ITEMS.length - 1, raw));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    isDraggingRef.current = false;
    suppressClickRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const distFromStart = Math.abs(e.clientX - startXRef.current);
    // Distinguish short tap (< 8px) from drag
    if (!isDraggingRef.current && distFromStart >= 8) {
      isDraggingRef.current = true;
      suppressClickRef.current = true;
      setDragging(true);
    }
    if (!isDraggingRef.current) return;

    const nowT = performance.now();
    const dt = Math.max(1, nowT - lastTimeRef.current);
    const velocity = Math.abs(e.clientX - lastXRef.current) / dt; // px/ms
    lastXRef.current = e.clientX;
    lastTimeRef.current = nowT;

    const pos = positionFromClientX(e.clientX);
    setDragPos(pos);
    // Stretch smoothly up to ~1.18 with horizontal velocity
    setStretchX(Math.max(1.04, Math.min(1.18, 1.05 + velocity * 0.14)));
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    pointerIdRef.current = null;

    const wasDragging = isDraggingRef.current;
    isDraggingRef.current = false;
    setDragging(false);

    const pos = cancelled ? activeIndex : positionFromClientX(e.clientX);
    const targetIdx = Math.round(pos);
    setDragPos(null);

    if (!cancelled) {
      const nextTab = NAV_ITEMS[targetIdx]?.id;
      if (nextTab && nextTab !== activeTab) {
        suppressClickRef.current = true;
        onSelectTab(nextTab);
      }
      if (wasDragging) {
        setStretchX(0.94);
        if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = window.setTimeout(() => setStretchX(1), 150);
      }
    } else {
      setStretchX(1);
    }
  };

  const isExternalSwiping = externalProgress !== null;
  const clampedExternal = isExternalSwiping
    ? Math.max(0, Math.min(NAV_ITEMS.length - 1, externalProgress))
    : null;
  const displayPos = dragging && dragPos !== null
    ? dragPos
    : clampedExternal !== null
    ? clampedExternal
    : activeIndex;

  const hoverIndex = Math.round(displayPos);
  const swipeDelta = clampedExternal !== null ? Math.abs(clampedExternal - activeIndex) : 0;
  const effectiveStretchX =
    isExternalSwiping
      ? Math.min(1.18, 1 + swipeDelta * 0.22)
      : stretchX;
  // Conserve droplet volume: squash slightly while stretched horizontally, expand slightly during settle squish, rest at 1.0
  const effectiveStretchY =
    effectiveStretchX > 1
      ? Math.max(0.90, 1 / Math.sqrt(effectiveStretchX))
      : effectiveStretchX < 1
      ? 1.04
      : 1;

  const translateXPx = slotWidth > 0 ? displayPos * slotWidth : 0;
  const dropletStyle: React.CSSProperties =
    slotWidth > 0
      ? {
          width: `${slotWidth}px`,
          transform: `translate3d(${translateXPx.toFixed(2)}px, 0, 0) scaleX(${effectiveStretchX.toFixed(3)}) scaleY(${effectiveStretchY.toFixed(3)})`,
        }
      : {
          width: `${100 / NAV_ITEMS.length}%`,
          transform: `translate3d(${(displayPos * 100).toFixed(2)}%, 0, 0) scaleX(${effectiveStretchX.toFixed(3)}) scaleY(${effectiveStretchY.toFixed(3)})`,
        };

  return (
    <div className="bottom-nav-wrap">
      <nav
        className={`bottom-nav${dragging ? ' is-dragging' : ''}`}
        aria-label="Primary navigation"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
      >
        {/* Single shared water-droplet indicator behind all 5 transparent buttons */}
        <div ref={trackRef} className="liquid-droplet-track" aria-hidden="true">
          <div
            data-testid="liquid-droplet"
            className={`liquid-droplet${dragging || isExternalSwiping ? ' is-dragging' : ''}`}
            style={dropletStyle}
          />
        </div>

        {NAV_ITEMS.map(({ id, label, Icon }, idx) => {
          const isActive = idx === hoverIndex;
          return (
            <button
              key={id}
              type="button"
              className={`bottom-nav__btn${isActive ? ' is-active' : ''}`}
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                if (activeTab !== id) {
                  onSelectTab(id);
                }
              }}
            >
              <Icon
                size={19}
                strokeWidth={isActive ? 2.3 : 1.85}
                className="bottom-nav__icon"
              />
              <span className="bottom-nav__label">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
