import type { ReactNode } from "react";

/** The blue track at the top of a screen: its name, and the numbers that matter there on glass. */
export function ScreenHero({ title, stats, children }: { title: string; stats?: { label: string; value: ReactNode }[]; children?: ReactNode }) {
  return (
    <header className="hero screen-hero">
      <h1>{title}</h1>
      {children}
      {stats && stats.length > 0 && (
        <dl className={`scoreboard${stats.length > 1 ? " scoreboard-even" : ""}`}>
          {stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd className={typeof s.value === "string" && s.value.length > 5 ? "is-words" : undefined}>{s.value}</dd></div>)}
        </dl>
      )}
    </header>
  );
}
