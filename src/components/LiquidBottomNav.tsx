import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
 * Floating liquid-glass bottom navigation bar with ONE shared water-droplet
 * indicator behind the 5 transparent tab buttons.
 * - Resting position is strictly locked to `activeTab` whenever `!dragging && externalProgress === null`
 * - Guaranteed pointer-capture release on pointerup, pointercancel, blur, and visibilitychange
 * - Non-looping ResizeObserver slot measurement
 */
export function LiquidBottomNav({
  activeTab,
  onSelectTab,
  externalProgress = null,
}: LiquidBottomNavProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const slotWidthRef = useRef(0);

  const [slotWidth, setSlotWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [stretchX, setStretchX] = useState(1);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab)
  );
  const prevActiveRef = useRef(activeIndex);

  const clearSettleTimer = () => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const forceResetPointer = useCallback(() => {
    const pid = pointerIdRef.current;
    const navEl = navRef.current;
    if (pid !== null && navEl) {
      try {
        if (navEl.hasPointerCapture(pid)) navEl.releasePointerCapture(pid);
      } catch {
        // Ignore NotFoundError on interrupted gestures
      }
    }
    pointerIdRef.current = null;
    isDraggingRef.current = false;
    suppressClickRef.current = false;
    setDragging(false);
    setDragPos(null);
    setStretchX(1);
  }, []);

  // Measure track & slot width dynamically via non-looping ResizeObserver
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      const nextSlot = w > 0 ? w / NAV_ITEMS.length : 0;
      if (nextSlot > 0 && Math.abs(nextSlot - slotWidthRef.current) > 0.25) {
        slotWidthRef.current = nextSlot;
        setSlotWidth(nextSlot);
      }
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

  // Safety cleanup: never leave drag/pointer capture stuck across app switch or notification shade
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') forceResetPointer();
    };
    window.addEventListener('blur', forceResetPointer);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', forceResetPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      clearSettleTimer();
    };
  }, [forceResetPointer]);

  // Snap droplet strictly onto activeIndex whenever activeTab changes
  useEffect(() => {
    const prev = prevActiveRef.current;
    prevActiveRef.current = activeIndex;
    if (!isDraggingRef.current) {
      setDragPos(null);
      setDragging(false);
    }
    if (isDraggingRef.current || externalProgress !== null) return;
    const dist = Math.abs(activeIndex - prev);
    clearSettleTimer();
    if (dist > 0) {
      const peak = Math.min(1.18, 1.10 + dist * 0.025);
      setStretchX(peak);
      settleTimerRef.current = window.setTimeout(() => {
        setStretchX(0.95);
        settleTimerRef.current = window.setTimeout(() => {
          setStretchX(1);
          settleTimerRef.current = null;
        }, 120);
      }, 170);
    } else {
      setStretchX(1);
    }
  }, [activeIndex, externalProgress]);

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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore WebView capture quirks
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const distFromStart = Math.abs(e.clientX - startXRef.current);
    if (!isDraggingRef.current && distFromStart >= 8) {
      isDraggingRef.current = true;
      suppressClickRef.current = true;
      setDragging(true);
    }
    if (!isDraggingRef.current) return;

    const nowT = performance.now();
    const dt = Math.max(1, nowT - lastTimeRef.current);
    const velocity = Math.abs(e.clientX - lastXRef.current) / dt;
    lastXRef.current = e.clientX;
    lastTimeRef.current = nowT;

    const pos = positionFromClientX(e.clientX);
    setDragPos(pos);
    setStretchX(Math.max(1.04, Math.min(1.18, 1.05 + velocity * 0.14)));
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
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
        clearSettleTimer();
        setStretchX(0.94);
        settleTimerRef.current = window.setTimeout(() => {
          setStretchX(1);
          settleTimerRef.current = null;
        }, 150);
      } else {
        setStretchX(1);
      }
    } else {
      setStretchX(1);
    }
  };

  const isExternalSwiping = externalProgress !== null;
  const clampedExternal = isExternalSwiping && Number.isFinite(externalProgress)
    ? Math.max(0, Math.min(NAV_ITEMS.length - 1, externalProgress))
    : null;
  // Strictly lock resting position to activeIndex whenever !dragging && clampedExternal === null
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
        ref={navRef}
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
