import { useState } from "react";
import { barPath, ticks } from "../../ui/chartScale";
import { formatShortDate } from "../../ui/labels";
import { useWidth } from "../../ui/useWidth";

export interface WeekVolume {
  start: string;
  plannedKm: number;
  doneKm: number;
  isCurrent: boolean;
}

const H = 190;
const PAD = { t: 10, r: 8, b: 24, l: 30 };

/** Planned km per week as a light target bar, with the km actually run drawn inside it. */
export function VolumeChart({ weeks }: { weeks: WeekVolume[] }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const maxV = Math.max(5, ...weeks.map((w) => Math.max(w.plannedKm, w.doneKm)));
  const yTicks = ticks(0, maxV);
  const yMax = Math.max(maxV, yTicks.at(-1)!);
  const plotW = Math.max(1, width - PAD.l - PAD.r);
  const slot = plotW / Math.max(1, weeks.length);
  const y = (v: number) => PAD.t + (1 - v / yMax) * (H - PAD.t - PAD.b);
  const base = y(0);
  const labelEvery = Math.ceil(weeks.length / Math.max(1, Math.floor(plotW / 44)));
  const hw = hover !== null ? weeks[hover] : null;
  const currentIdx = weeks.findIndex((w) => w.isCurrent);
  // Regular date labels step aside for the "this week" label so they never overlap.
  const showLabel = (i: number) =>
    i === currentIdx || (i % labelEvery === 0 && (currentIdx < 0 || Math.abs(i - currentIdx) >= Math.max(2, labelEvery)));

  return (
    <div className="chart" ref={box}>
      <ul className="legend">
        <li><span className="swatch s-done" />בוצע</li>
        <li><span className="swatch s-planned" />מתוכנן</li>
      </ul>
      {width > 0 && (
        <svg width={width} height={H} direction="ltr" role="img" aria-label="נפח שבועי מתוכנן מול בפועל" onPointerLeave={() => setHover(null)}>
          {yTicks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? "axis-zero" : "grid"} x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} />
              <text className="tick" x={PAD.l - 6} y={y(t) + 4} textAnchor="end">{t}</text>
            </g>
          ))}
          {weeks.map((w, i) => {
            const x0 = PAD.l + i * slot;
            const pw = Math.max(2, slot - 4);
            const dw = Math.max(2, pw * 0.55);
            return (
              <g key={w.start} onPointerEnter={() => setHover(i)} onClick={() => setHover(i)}>
                <rect className="hit" x={x0} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} />
                <path className="s-planned bar" d={barPath(x0 + 2, y(w.plannedKm), pw, base - y(w.plannedKm))} />
                <path className="s-done bar" d={barPath(x0 + 2 + (pw - dw) / 2, y(w.doneKm), dw, base - y(w.doneKm))} />
                {showLabel(i) && (
                  <text className={`tick${w.isCurrent ? " tick-strong" : ""}`} x={x0 + slot / 2} y={H - 8} textAnchor="middle">
                    {w.isCurrent ? "השבוע" : formatShortDate(w.start)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {hw && hover !== null && (
        <div className="tooltip" style={{ left: Math.min(Math.max(PAD.l + (hover + 0.5) * slot, 70), width - 70) }}>
          <strong>שבוע {formatShortDate(hw.start)}</strong>
          <span>{hw.doneKm} מתוך {hw.plannedKm} ק"מ</span>
        </div>
      )}
      <details className="table-view">
        <summary>הצגה כטבלה</summary>
        <table>
          <thead><tr><th>שבוע</th><th>מתוכנן</th><th>בוצע</th></tr></thead>
          <tbody>
            {weeks.map((w) => <tr key={w.start}><td>{formatShortDate(w.start)}</td><td>{w.plannedKm}</td><td>{w.doneKm}</td></tr>)}
          </tbody>
        </table>
      </details>
    </div>
  );
}
