import { AthleteApp } from "./features/athlete/AthleteApp";
import { AuthScreen } from "./features/auth/AuthScreen";
import { CoachApp } from "./features/coach/CoachApp";
import { useSession } from "./state/useSession";
import { Loading } from "./ui/Loading";

/**
 * Local mode: one runner in this browser. With the cloud: sign in; trainees see their own plan
 * (and pick a coach), coaches see all their trainees and can open and change each one.
 */
export function App() {
  const session = useSession();
  switch (session.kind) {
    case "loading":
      return <Loading />;
    case "error":
      return <p className="error-bar" role="alert">{session.message}</p>;
    case "local":
      return <AthleteApp store={session.store} extras={session.extras} />;
    case "signedOut":
      return <AuthScreen auth={session.auth} />;
    case "account": {
      const { api } = session;
      if (api.account.role === "coach") return <CoachApp key={api.account.uid} api={api} />;
      return <AthleteApp key={api.account.uid} store={api.storeFor(api.account.uid)} account={api} />;
    }
  }
}
