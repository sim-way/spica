import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  projectDomainAggregateMap,
  projectSystemContextDiagram,
  validateAdm,
  type AstRoot,
  type ValidationResult
} from "@simway/spica";
import "./index.css";
import { CANONICAL_LIBRARY_MODEL } from "./sampleModel";
import { DEFAULT_TAB, type LensTab } from "./tabs";
import { buildDriftModel } from "./lib/drift";
import { WorkspaceHeader } from "./components/WorkspaceHeader";
import { MermaidCanvas } from "./components/MermaidCanvas";
import { DddCrewCanvas } from "./components/DddCrewCanvas";
import { ContractViewer } from "./components/ContractViewer";
import { UmlAuditModal } from "./components/UmlAuditModal";
import { DiagnosticsDrawer } from "./components/DiagnosticsDrawer";

export interface CustomStudioTab {
  id: string;
  label: string;
  render: (model: AstRoot) => ReactNode;
}

export interface SpicaStudioProps {
  initialModel?: AstRoot;
  onModelChange?: (model: AstRoot) => void;
  diagnostics?: ValidationResult | boolean;
  shareUrl?: string;
  shareUrlIngestion?: boolean;
  customTabs?: CustomStudioTab[];
  logoUrl?: string;
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return atob(normalized + padding);
}

export function ingestSharedModel(shareUrl: string): AstRoot | null {
  try {
    const url = new URL(shareUrl);
    const encoded =
      url.searchParams.get("model") ??
      url.searchParams.get("adm") ??
      url.searchParams.get("spec") ??
      url.hash.replace(/^#(?:adm=|model=|spec=)?/, "");
    if (!encoded) return null;
    const decoded = encoded.startsWith("{")
      ? encoded
      : decodeBase64Url(decodeURIComponent(encoded));
    return JSON.parse(decoded) as AstRoot;
  } catch {
    return null;
  }
}

export function SpicaStudio({
  initialModel,
  onModelChange,
  diagnostics,
  shareUrl,
  shareUrlIngestion = true,
  customTabs = [],
  logoUrl
}: SpicaStudioProps = {}) {
  const [activeTab, setActiveTab] = useState<string>(DEFAULT_TAB);
  const [model, setModel] = useState<AstRoot>(initialModel ?? CANONICAL_LIBRARY_MODEL);
  const [selectedAggregate, setSelectedAggregate] = useState<string>(
    (initialModel ?? CANONICAL_LIBRARY_MODEL).aggregates[0]?.name ?? ""
  );
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [umlOpen, setUmlOpen] = useState(false);
  const [drifted, setDrifted] = useState(false);

  useEffect(() => {
    if (initialModel) {
      setModel(initialModel);
      setSelectedAggregate(initialModel.aggregates[0]?.name ?? "");
      setDrifted(false);
    }
  }, [initialModel]);

  useEffect(() => {
    if (!shareUrlIngestion || !shareUrl) return;
    const sharedModel = ingestSharedModel(shareUrl);
    if (sharedModel) {
      setModel(sharedModel);
      setSelectedAggregate(sharedModel.aggregates[0]?.name ?? "");
      setDrifted(false);
    }
  }, [shareUrl, shareUrlIngestion]);

  useEffect(() => {
    onModelChange?.(model);
  }, [model, onModelChange]);

  const activeModel = useMemo(() => (drifted ? buildDriftModel(model) : model), [model, drifted]);
  const liveValidation = useMemo(() => validateAdm(activeModel), [activeModel]);
  const validation =
    typeof diagnostics === "object" ? diagnostics : liveValidation;

  useEffect(() => {
    if (!activeModel.aggregates.some((aggregate) => aggregate.name === selectedAggregate)) {
      setSelectedAggregate(activeModel.aggregates[0]?.name ?? "");
    }
  }, [activeModel, selectedAggregate]);

  const diagram = useMemo(() => {
    if (activeTab === "c4") {
      return { source: projectSystemContextDiagram(activeModel), title: "system-context" };
    }
    if (activeTab === "domain-map") {
      return { source: projectDomainAggregateMap(activeModel), title: "domain-map" };
    }
    return null;
  }, [activeTab, activeModel]);

  const handleTabChange = (tab: LensTab | string) => {
    if (tab === "uml-audit") {
      setUmlOpen(true);
    } else {
      setActiveTab(tab);
    }
  };

  const handleImportModel = (imported: AstRoot) => {
    setDrifted(false);
    setModel(imported);
    setSelectedAggregate(imported.aggregates[0]?.name ?? "");
    setActiveTab("ddd-canvas");
  };

  const customTab = customTabs.find((tab) => tab.id === activeTab);

  return (
    <div className="studio-shell">
      <WorkspaceHeader
        model={activeModel}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        selectedAggregate={selectedAggregate}
        onAggregateChange={setSelectedAggregate}
        errorCount={validation.errors.length}
        warningCount={validation.warnings.length}
        onOpenDiagnostics={() => setDiagnosticsOpen((open) => !open)}
        customTabs={customTabs.map(({ id, label }) => ({ id, label }))}
        logoUrl={logoUrl}
      />

      <main className="studio-main">
        {diagram && <MermaidCanvas diagram={diagram.source} title={diagram.title} />}
        {activeTab === "ddd-canvas" && (
          <DddCrewCanvas
            model={activeModel}
            selectedAggregate={selectedAggregate}
            onSelectAggregate={setSelectedAggregate}
            onImportModel={handleImportModel}
          />
        )}
        {activeTab === "contracts" && <ContractViewer model={activeModel} />}
        {customTab && customTab.render(activeModel)}
        {drifted && (
          <div className="drift-banner">
            Showing a <strong>drifted</strong> model to demonstrate live diagnostics.
          </div>
        )}
      </main>

      {diagnostics !== false && (
        <DiagnosticsDrawer
          validation={validation}
          open={diagnosticsOpen}
          onClose={() => setDiagnosticsOpen(false)}
          onInjectDrift={typeof diagnostics === "object" ? undefined : () => setDrifted((value) => !value)}
        />
      )}
      <UmlAuditModal open={umlOpen} onClose={() => setUmlOpen(false)} />
    </div>
  );
}

export const App = SpicaStudio;

