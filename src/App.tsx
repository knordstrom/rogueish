import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { CharacterPane } from "./components/CharacterPane";
import { MapPane } from "./components/MapPane";
import { TabbedSidebar } from "./components/TabbedSidebar";
import { Topbar } from "./components/Topbar";
import "./styles.css";

export function App() {
  return (
    <div className="app-shell">
      <Topbar name={APP_NAME} version={APP_VERSION} />
      <main className="workspace">
        <CharacterPane />
        <MapPane />
        <TabbedSidebar />
      </main>
    </div>
  );
}
