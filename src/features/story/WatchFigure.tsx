import { useEffect, useRef, useState } from "react";
import { driveWatch } from "./drive";

/** The watch on its own: it opens, then moves to the layer in focus (0 screen, 1 plan, 2 board, 3 back). */
export default function WatchFigure({ focus, fallback }: { focus: number; fallback: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef(focus);
  const wake = useRef(() => {});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canvas.current) return;
    const run = driveWatch(canvas.current, {
      goal: () => ({ open: 1, focus: layer.current, along: 0.25 + layer.current * 0.15, turnX: 0, turnY: 0 }),
      from: { open: 0, focus, along: 0, turnX: 0, turnY: 0 },
      ease: 260,
      centred: true,
      onFail: () => setFailed(true),
    });
    wake.current = run.wake;
    return run.stop;
    // Set up once; a change of layer is picked up below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    layer.current = focus;
    wake.current();
  }, [focus]);

  return failed ? <span className="intro-icon">{fallback}</span> : <canvas ref={canvas} />;
}
