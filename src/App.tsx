import { AthleteApp } from "./features/athlete/AthleteApp";
import { StartShared } from "./features/share/StartShared";
import { useSession } from "./state/useSession";

/** One page for the runner and the coach alike: everyone with the link sees and changes everything. */
export function App() {
  const session = useSession();
  switch (session.kind) {
    case "loading":
      return <p className="loading">טוען…</p>;
    case "error":
      return <p className="error-bar" role="alert">{session.message}</p>;
    case "local":
      return <AthleteApp store={session.store} extras={session.extras} />;
    case "start":
      return <StartShared create={session.create} />;
    case "shared":
      return <AthleteApp store={session.store} share={{ link: session.shareLink, leave: session.leave }} />;
  }
}
