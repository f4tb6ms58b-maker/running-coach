import { useState } from "react";
import type { LoadDay } from "../../domain/performance";
import { ticks } from "../../ui/chartScale";
import { formatDate, formatShortDate } from "../../ui/labels";
import { useWidth } from "../../ui/useWidth";

const H = 240;
const PAD = { t: 18, r: 10, b: 26, l: 34 };
/** Past this many days the lines take one point a week: daily fatigue rises and falls with every run. */
const WEEKLY_FROM_DAYS = 42;

const SERIES = [
  { key: "fitness", label: "כושר", cls: "s-fitness" },
  { key: "fatigue", label: "עייפות", cls: "s-fatigue" },
  { key: "form", label: "רעננות", cls: "s-form" },
] as const;

/** Fitness, fatigue and form over the whole plan; the part after today is the plan's forecast. */
export function PerformanceChart({ series, today }: { series: LoadDay[]; today: string }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = series.length;

  const maxV = Math.max(10, ...series.map((d) => Math.max(d.fitness, d.fatigue)));
  const minV = Math.min(0, ...series.map((d) => d.form));
  const yTicks = ticks(minV, maxV * 1.05);
  const yMin = Math.min(minV, yTicks[0]);
  const yMax = Math.max(maxV * 1.05, yTicks.at(-1)!);
  const plotW = Math.max(1, width - PAD.l - PAD.r);
  const x = (i: number) => PAD.l + (n > 1 ? (i / (n - 1)) * plotW : 0);
  const y = (v: number) => PAD.t + ((yMax - v) / (yMax - yMin)) * (H - PAD.t - PAD.b);

  const split = series.findIndex((d) => d.projected);
  const lastActual = split === -1 ? n - 1 : Math.max(0, split - 1);
  const step = n > WEEKLY_FROM_DAYS ? 7 : 1;
  const points = (from: number, to: number) => {
    const out: number[] = [];
    for (let i = from; i <= to; i++) if (i === from || i === to || i % step === 0) out.push(i);
    return out;
  };
  const line = (key: "fitness" | "fatigue" | "form", from: number, to: number) =>
    points(from, to).map((i, j) => `${j ? "L" : "M"}${x(i).toFixed(1)},${y(series[i][key]).toFixed(1)}`).join("");
  const formArea = `${line("form", 0, n - 1)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`;

  const monthTicks = series
    .map((d, i) => ({ d, i }))
    .filter(({ d }, i) => i === 0 || d.date.endsWith("-01") || (n <= 70 && d.date.endsWith("-15")))
    // keep labels at least 44px apart; a month start wins over the first day
    .filter((t, k, all) => !(t.i === 0 && all[k + 1] && x(all[k + 1].i) - x(0) < 44));
  const todayIdx = series.findIndex((d) => d.date === today);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - rect.left - PAD.l) / plotW) * (n - 1))));
    // snap to a drawn point, so the dots sit on the lines
    const snapped = step === 1 || i === n - 1 || i === lastActual ? i : Math.round(i / step) * step;
    setHover(Math.min(n - 1, snapped));
  };

  const h = hover !== null ? series[hover] : null;

  return (
    <div className="chart" ref={box}>
      <ul className="legend">
        {SERIES.map((s) => <li key={s.key}><span className={`swatch ${s.cls}`} />{s.label}</li>)}
        <li><span className="swatch s-projected" />תחזית לפי התוכנית</li>
      </ul>
      {width > 0 && n > 1 && (
        <svg width={width} height={H} direction="ltr" role="img" aria-label="גרף כושר, עייפות ורעננות" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {yTicks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? "axis-zero" : "grid"} x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} />
              <text className="tick" x={PAD.l - 6} y={y(t) + 4} textAnchor="end">{t}</text>
            </g>
          ))}
          {monthTicks.map(({ d, i }) => (
            <text key={d.date} className="tick" x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "middle"}>{formatShortDate(d.date)}</text>
          ))}
          <path className="s-form area" d={formArea} />
          {SERIES.map((s) => (
            <g key={s.key} className={`${s.cls} line`}>
              <path d={line(s.key, 0, lastActual)} />
              {split !== -1 && <path className="projected" d={line(s.key, lastActual, n - 1)} />}
            </g>
          ))}
          {todayIdx >= 0 && (
            <g className="today-mark">
              <line x1={x(todayIdx)} x2={x(todayIdx)} y1={PAD.t} y2={H - PAD.b} />
              <text x={x(todayIdx)} y={PAD.t - 6} textAnchor="middle">היום</text>
            </g>
          )}
          {h && hover !== null && (
            <g className="crosshair">
              <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} />
              {SERIES.map((s) => <circle key={s.key} className={s.cls} cx={x(hover)} cy={y(h[s.key])} r={4.5} />)}
            </g>
          )}
        </svg>
      )}
      {h && hover !== null && (
        <div className="tooltip" style={{ left: Math.min(Math.max(x(hover), 100), width - 100) }}>
          <strong>{formatDate(h.date)}{h.projected && " (תחזית)"}</strong>
          <span>כושר {Math.round(h.fitness)} · עייפות {Math.round(h.fatigue)}</span>
          <span>רעננות <bdi dir="ltr">{Math.round(h.form)}</bdi> · עומס {Math.round(h.tss)}</span>
        </div>
      )}
      <details className="table-view">
        <summary>הצגה כטבלה</summary>
        <table>
          <thead><tr><th>תאריך</th><th>כושר</th><th>עייפות</th><th>רעננות</th></tr></thead>
          <tbody>
            {series.filter((_, i) => i % 7 === 0 || i === n - 1).map((d) => (
              <tr key={d.date}>
                <td>{formatShortDate(d.date)}{d.projected && " *"}</td>
                <td>{Math.round(d.fitness)}</td>
                <td>{Math.round(d.fatigue)}</td>
                <td><bdi dir="ltr">{Math.round(d.form)}</bdi></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">* תחזית לפי התוכנית</p>
      </details>
    </div>
  );
}
