import { useMemo } from "react";
import { SpicaStudio, type CustomStudioTab } from "@simway/spica-studio";
import { InstallCliPanel } from "./components/InstallCliPanel";
import { INSTALL_TAB_ID, INSTALL_TAB_LABEL } from "./installOptions";
import "./install-panel.css";

export function App() {
  const customTabs = useMemo<CustomStudioTab[]>(
    () => [
      {
        id: INSTALL_TAB_ID,
        label: INSTALL_TAB_LABEL,
        render: () => <InstallCliPanel />
      }
    ],
    []
  );

  return (
    <SpicaStudio
      shareUrl={window.location.href}
      customTabs={customTabs}
      logoUrl="/spica-logo.svg"
    />
  );
}
