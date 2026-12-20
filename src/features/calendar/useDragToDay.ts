import { type MouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from "react";

export interface DragState {
  id: string;
  label: string;
  x: number;
  y: number;
  /** The day under the pointer, from the nearest [data-date] element. */
  over: string | null;
}

interface Pending {
  id: string;
  label: string;
  startX: number;
  startY: number;
  touch: boolean;
  active: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

const dayAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-date]") as HTMLElement | null)?.dataset.date ?? null;

/**
 * Drag a workout chip to another day. Mouse: press and move. Touch: press and hold for a
 * moment, then drag (a quick swipe still scrolls the calendar as usual).
 */
export function useDragToDay(onDrop: (id: string, date: string) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const pending = useRef<Pending | null>(null);
  const suppressClick = useRef(false);
  const dropRef = useRef(onDrop);
  useEffect(() => {
    dropRef.current = onDrop;
  }, [onDrop]);

  useEffect(() => {
    const show = (p: Pending, x: number, y: number) => setDrag({ id: p.id, label: p.label, x, y, over: dayAt(x, y) });
    const cancel = () => {
      if (pending.current?.timer) clearTimeout(pending.current.timer);
      pending.current = null;
      setDrag(null);
    };
    const move = (e: PointerEvent) => {
      const p = pending.current;
      if (!p) return;
      if (!p.active) {
        const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
        if (p.touch) {
          if (dist > 8) cancel(); // moved before the hold: the user is scrolling
          return;
        }
        if (dist < 6) return;
        p.active = true;
      }
      show(p, e.clientX, e.clientY);
    };
    const up = (e: PointerEvent) => {
      const p = pending.current;
      if (!p) return;
      if (p.timer) clearTimeout(p.timer);
      if (p.active) {
        // The click that follows a drop must not open the workout. It fires right after this
        // event, if at all (not when the pointer ends over another element), so clear the flag after.
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 0);
        const date = dayAt(e.clientX, e.clientY);
        if (date) dropRef.current(p.id, date);
      }
      pending.current = null;
      setDrag(null);
    };
    // While dragging by touch, stop the page from scrolling under the finger.
    const touchMove = (e: TouchEvent) => {
      if (pending.current?.active) e.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    document.addEventListener("touchmove", touchMove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      document.removeEventListener("touchmove", touchMove);
    };
  }, []);

  /** Props for a draggable chip. Stable, so weeks that are not involved skip re-rendering. */
  const bind = useCallback((id: string, label: string) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      const p: Pending = { id, label, startX: e.clientX, startY: e.clientY, touch: e.pointerType !== "mouse", active: false };
      if (p.touch) {
        p.timer = setTimeout(() => {
          if (pending.current !== p) return;
          p.active = true;
          navigator.vibrate?.(15);
          setDrag({ id, label, x: p.startX, y: p.startY, over: dayAt(p.startX, p.startY) });
        }, 350);
      }
      pending.current = p;
    },
    onClickCapture: (e: MouseEvent) => {
      if (suppressClick.current) {
        suppressClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onContextMenu: (e: MouseEvent) => e.preventDefault(), // the long press is ours, not the browser's menu
  }), []);

  return { drag, bind };
}
