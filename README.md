<p align="center">
  <img src="assets/spica-banner.svg" alt="Spica — Open Domain Model and Projection Toolchain for SDD" width="600" />
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@simway/spica"><img src="https://img.shields.io/badge/npm-@simway%2Fspica-blue.svg?style=flat" alt="npm package" /></a>
  <a href="llms.txt"><img src="https://img.shields.io/badge/llms.txt-Agent_Ready-6366f1?style=flat" alt="llms.txt" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-475569.svg?style=flat" alt="License: Apache 2.0" /></a>
  <a href="https://www.slopmanifesto.com/"><img src="https://img.shields.io/badge/Principles-No_AI_Slop-111827.svg?style=flat" alt="No AI Slop Manifesto" /></a>
</p>

---

> **Spica is a practical exploration of the [No AI Slop Manifesto](https://www.slopmanifesto.com/).**

> **One Domain Model. Multiple Projections.**  
> Open ADM is the single source of truth for domain concepts. Spica uses it behind the scenes to generate C4 diagrams, domain maps, DDD canvases, and OpenAPI contracts.
>  
> 🤖 **For AI Agents:** `npx skills add sim-way/spica --skill spica-architect`

---

### 🧠 What is Spica?

Spica is a Spec-Driven Development toolchain that turns a machine-verifiable
domain model into architecture diagrams, API contracts, and project artifacts.

**Open ADM** (Application Domain Model) is a structured format for business
concepts such as entities, lifecycle states, commands, events, and invariants.
Spica generates:

| Output | Command | Purpose |
| :--- | :--- | :--- |
| C4 Diagram | `spica project-c4 <file>` | System architecture documentation |
| Domain Map | `spica project-domain-map <file>` | Aggregate boundaries & state lifecycles |
| DDD Canvas | `spica build` | Team discovery & visual modeling |
| OpenAPI 3.0 | `spica project-openapi <file>` | REST API contracts |
| Kiro Specs | `spica project-kiro <file>` | Requirements, design, and implementation tasks |

Open ADM provides one source of truth for deterministic validation and multiple
technology-agnostic projections.

---

### When to Use Spica (and When NOT To)

**Use Spica for** stateful, multi-actor business systems, such as fintech, SaaS billing, ERP/CRM, logistics, healthcare, reservations, and workflow approval engines.

**Do NOT use Spica for** compilers or parsers (including Spica itself), image/video codecs, pure algorithmic calculations, CLI utilities, or game loops. Use a general-purpose programming language for those.

---

### ⚡ Quick Start

**Option 1: Standalone Zero-Runtime Binary (No Node.js required)**

```bash
# macOS & Linux
curl -fsSL https://spica.simway.io/install.sh | sh

# Homebrew (macOS & Linux)
brew install sim-way/tap/spica
```

```powershell
# Windows (PowerShell)
irm https://spica.simway.io/install.ps1 | iex
```

These installers run downloaded scripts; inspect them first if you prefer.

**Option 2: Node.js (requires Node.js 20+)**

Install globally for regular use:

```bash
npm install --global @simway/spica
spica --version
```

Without a global install, run commands as
`npx -y @simway/spica <command>` instead of `spica <command>`. The examples
below assume a global install.

For development diagnostics, `spica --build-timestamp` prints the installed
artifact's build time in UTC (ISO 8601). `spica --version` remains unchanged.

```bash
# Initialize tooling for your IDE (replace vscode as needed)
spica init --ide vscode

# Create and validate a domain model
spica new Billing --actor Admin --aggregate Invoice
spica validate .spica/Billing.adm.json

# Build all projections; build also validates the model
spica build .spica/Billing.adm.json

# Or generate individual projections
spica project-c4 .spica/Billing.adm.json -o c4.mmd
spica project-domain-map .spica/Billing.adm.json -o map.mmd
spica project-openapi .spica/Billing.adm.json -o openapi.json
```

Set `SPICA_OUTPUT_DIR` to change the default output directory for `spica new`
and `spica build`. Build also searches that directory for an ADM before its
usual locations. An explicit `--out` takes precedence; other commands and
files written directly by agents are unaffected.

---

### 🧪 AX Evaluation: Benchmarking AI Agent Capabilities (for developers)

Spica includes a separate **AX (Agent eXperience) evaluation package** that
uses Promptfoo to run coding agents against domain-modeling scenarios and score
their outputs in a concrete project. The directory from which the eval is run
is the target: agents inspect and work directly in it, so they may change
project files. From the Spica repository root, this command evaluates Spica
itself. Agent runs call the configured LLM and may execute commands; run them
only with trusted agent CLIs and credentials.

```bash
pnpm --filter @simway/spica-eval eval
```

The evaluation package is for Spica contributors and agent/tool developers,
not part of the usual modeling workflow. Its unit tests use local fixtures and
never make LLM calls. See `packages/eval/README.md` for supported agent CLIs,
configuration, and execution-safety details.

---

### 🤖 Supported AI Coding Agents

Spica can install agent skills and configure IDE project files:

| Agent / IDE | `spica skill install` (`SKILL.md`) | `spica init` (Project Config) |
| :--- | :--- | :--- |
| **Claude Code** | ✅ `--agent claude` (`.claude/skills/`) | ✅ `--ide claude` (`CLAUDE.md`) |
| **OpenAI Codex** | ✅ `--agent codex` (`~/.codex/skills/`, local `.agents/skills/`) | ✅ `--ide codex` (`CODEX.md`) |
| **GitHub Copilot / VS Code** | ✅ `--agent copilot` (`~/.copilot/skills/`, local `.github/skills/`) | ✅ `--ide copilot` / `--ide vscode` |
| **Cursor** | ✅ `--agent cursor` (`.cursor/skills/`) | ✅ `--ide cursor` (`.cursor/rules/spica.mdc`) |
| **OpenClaw** | ✅ `--agent openclaw` (`.openclaw/skills/`) | — |

```bash
# Auto-detect the installed agent
npx -y @simway/spica skill install

# Install for a specific agent in this project
npx -y @simway/spica skill install --agent copilot --local
```

---

### 🛠️ Local Development

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) for contribution guidelines.

---

### 📚 Resources

- 🤖 [Claude Code & Agent Skill](skills/spica-architect/SKILL.md)
- 🤖 [Spica Architect Prompt](prompts/spica-architect.md)
