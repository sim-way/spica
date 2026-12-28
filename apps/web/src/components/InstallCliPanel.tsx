import { useState } from "react";
import {
  BROWSER_QUICKSTART_TEXT,
  NPX_QUICKSTART_COMMANDS,
  STANDALONE_INSTALL_OPTIONS,
  STANDALONE_VERIFY_COMMANDS
} from "../installOptions";

async function copyCommand(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.select();
  document.execCommand("copy");
  document.body.removeChild(el);
}

function CommandBlock({ id, command }: { id: string; command: string }) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const onCopy = async () => {
    try {
      await copyCommand(command);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  return (
    <div className="install-cmd-row">
      <pre className="install-cmd-pre">
        <code>{command}</code>
      </pre>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onCopy}>
        {copiedId === id ? "✓ Copied" : "Copy"}
      </button>
    </div>
  );
}

export function InstallCliPanel() {
  return (
    <div className="install-panel">
      <div className="install-container">
        <section className="install-browser-callout" aria-label="Browser quickstart">
          <div className="install-callout-badge">Zero-Install Browser Studio</div>
          <p className="install-callout-text">
            {BROWSER_QUICKSTART_TEXT}{" "}
            Use <strong>Domain Canvas</strong> to import/export DDD Markdown,{" "}
            <strong>OpenAPI / ADM</strong> to copy or download specs, and{" "}
            <strong>System Context</strong> / <strong>Domain Map</strong> to export SVG &amp; PNG.
          </p>
        </section>

        <header className="install-hero">
          <h1 className="install-title">No Node.js? Install standalone binary</h1>
          <p className="install-subtitle">
            Run Spica in Python, Go, Rust, Java, C++, or minimal container environments with zero
            Node.js or npm runtime dependencies. Every binary is verified by SHA-256 checksum from{" "}
            <a
              className="install-link"
              href="https://github.com/sim-way/spica/releases"
              target="_blank"
              rel="noreferrer"
            >
              GitHub Releases
            </a>
            .
          </p>
        </header>

        <div className="install-grid">
          {STANDALONE_INSTALL_OPTIONS.map((option) => (
            <article key={option.id} className="install-card">
              <div className="install-card-head">
                <h2 className="install-card-title">{option.platform}</h2>
                <span className="badge badge-cyan">{option.badge}</span>
              </div>
              <CommandBlock id={option.id} command={option.command} />
              <p className="install-card-note">{option.note}</p>
            </article>
          ))}
        </div>

        <div className="install-secondary-grid">
          <article className="install-card">
            <div className="install-card-head">
              <h2 className="install-card-title">Verify &amp; Run (Zero Node.js)</h2>
              <span className="badge badge-cyan">CLI</span>
            </div>
            <CommandBlock id="verify" command={STANDALONE_VERIFY_COMMANDS} />
            <p className="install-card-note">
              Creates <code>.spica/ECommerce.adm.json</code>, verifies domain invariants offline in{" "}
              &lt;50ms, and builds OpenAPI, C4, Domain Map, and DDD projections.
            </p>
          </article>

          <article className="install-card">
            <div className="install-card-head">
              <h2 className="install-card-title">Have Node.js 20+? Use npx</h2>
              <span className="install-badge-muted">npm / npx</span>
            </div>
            <CommandBlock id="npx" command={NPX_QUICKSTART_COMMANDS} />
            <p className="install-card-note">
              Zero local install for JavaScript/TypeScript projects via{" "}
              <code>@simway/spica</code>.
            </p>
          </article>
        </div>
      </div>
    </div>
  );
}
