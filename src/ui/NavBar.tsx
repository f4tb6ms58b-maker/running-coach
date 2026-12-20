import { CalendarIcon, ChartIcon, ProfileIcon, TodayIcon } from "./icons";
import type { Route } from "./useHashRoute";

const ITEMS: { route: Route; label: string; Icon: () => React.JSX.Element }[] = [
  { route: "today", label: "היום", Icon: TodayIcon },
  { route: "calendar", label: "לוח", Icon: CalendarIcon },
  { route: "progress", label: "התקדמות", Icon: ChartIcon },
  { route: "profile", label: "פרופיל", Icon: ProfileIcon },
];

export function NavBar({ route, go }: { route: Route; go: (r: Route) => void }) {
  return (
    <nav className="nav" aria-label="ניווט ראשי">
      <span className="brand">צעד</span>
      {ITEMS.map(({ route: r, label, Icon }) => (
        <a
          key={r}
          href={`#${r}`}
          className={route === r ? "active" : ""}
          aria-current={route === r ? "page" : undefined}
          onClick={(e) => { e.preventDefault(); go(r); }}
        >
          <Icon />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
