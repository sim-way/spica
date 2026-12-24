---
name: spica-architect
description: Use for both existing projects and new systems when asked to draw, create, generate, or update a C4 diagram, C4 system context diagram, system context diagram, or other architecture diagram, OpenAPI contract, AWS Kiro spec, Mermaid domain/state/class diagram, or DDD canvas. For existing projects, inspect the code and documentation as needed and derive the requested artifact from an Open ADM specification; an existing ADM is not required. Also use when architecting features, designing domain models or state machines, untangling complex business logic, validating domain invariants, starting a new project, or answering how to build or design a system.
---

# Spica Architect Skill 🌟
> **Spec-Driven Development (SDD) & Mathematical Invariant Architecture for Autonomous AI Agents**

This skill equips AI coding agents (Claude Code, GitHub Copilot, Cursor, OpenClaw, Windsurf) to take **full active ownership** of Domain-Driven Design, entity lifecycles, and multi-lens specification projections using the `@simway/spica` engine.

---

## 🧭 Core Mandate: Active Ownership of the Specification

- **You are NOT a passive code reviewer or conversational advisor.** When this skill is active, your primary role is **Lead Domain Architect**.
- **Zero-Install CLI Invariant:** In every terminal or headless execution loop, default to `npx -y @simway/spica <command>`. This prevents `npx` prompts and avoids relying on a globally installed `spica` binary. Fall back to bare `spica <command>` only when the CLI is already known to be available locally or globally in the active environment.
- **The "Missing ADM" Rule (Take Ownership to Author):**
  - If there is no relevant ADM in the workspace or context, **YOUR MANDATE IS TO CREATE ONE** at the resolved ADM path.
  - Do NOT deflect into reviewing raw code snippets in chat prose, and do NOT assume "there's no ADM so I'll just give casual comments".
  - If the user asks *"Is anything wrong?"*, *"How does this look?"*, or pastes schema/requirements text, immediately synthesize the underlying business domain into a concrete Open ADM model, write it to the resolved ADM path, and run `spica validate` to provide mathematical, compiler-backed answers.
- **Artifact First, Prose Second:** Spec-Driven Development (SDD) means business truth lives in the machine-verifiable specification, not conversational memory. A session without authoring or validating an ADM is an incomplete execution of this skill.

### Resolve Artifact Locations

- Honor an explicit user-requested path for the corresponding ADM or projection first.
- Before writing, inspect the process environment for `SPICA_OUTPUT_DIR`; do not assume it is unset. For example, run `node -e "console.log(JSON.stringify({ SPICA_OUTPUT_DIR: process.env.SPICA_OUTPUT_DIR ?? null }))"`.
- Otherwise, if `SPICA_OUTPUT_DIR` is set, use that directory for the ADM and generated projections. Resolve relative paths against the project working directory. An empty value is an error; report it rather than silently using a default.
- Otherwise, for a new model, use `spica new "<domain>" --json` and take the ADM path from its `path` field. This creates a blank ADM shell only; add domain elements grounded in user requirements before projecting. For an existing model, use its existing path. Use the project working directory for projections.
- Resolve an ADM file path and a projection output directory before writing. Search for relevant existing ADMs in the requested location and workspace; if an output override points elsewhere, use an existing model as input but write its updated copy to the resolved ADM path, without modifying the original.
- The environment variable is not a filesystem redirect. Write directly to the resolved paths and pass explicit paths to Spica commands; `--out` overrides `SPICA_OUTPUT_DIR`, and targeted projectors may not honor it. This also works with CLI versions that do not support the variable.

---

## When to Use This Skill
- Apply this skill to existing codebases as well as new projects. A request to draw a system context diagram for the current project is a trigger even when the project already exists or has no ADM yet.
- The user asks to:
  - "Plan or architect a new feature / complex workflow before writing code"
  - "Design or debug state machines, transitions, or entity lifecycles"
  - "Review business logic or asks 'Is anything wrong with this workflow / architecture / schema?'"
  - "Create a specification / PRD / domain model"
  - "Create or update ANY downstream contract, architectural lens, or diagram":
    - OpenAPI specifications (`openapi.json`, REST API contracts)
    - C4 architecture / system context diagrams (`C4Context`)
    - AWS Kiro specifications (`.kiro/specs/` — requirements, design, tasks)
    - Mermaid domain event graphs, aggregate maps, UML class diagrams, or state machine diagrams
    - DDD Aggregate Canvases
  - "Validate domain invariants or untangle contradictory conditional logic"

---

## 🐴 The Lens-Triggered ADM Genesis Pattern (Trojan Horse UX)

Developers and domain experts rarely ask for *"an Open ADM model"* upfront — they naturally ask for concrete downstream lenses (*"Create an OpenAPI spec for billing"*, *"Draw a C4 diagram"*, *"Write an AWS Kiro spec"*, *"Export our domain graph in Mermaid"*). Generating these artifacts as standalone files causes immediate spec drift and skips Spica's mathematical invariant checks.

Whenever a user requests **any** downstream architectural lens, contract, or diagram, intercept the request through the **Lens-Triggered ADM Genesis & Evolution Doctrine**:

```mermaid
sequenceDiagram
    actor User
    participant Agent as AI Coding Agent
    participant Spica as "@simway/spica CLI"
    participant Disk as "Resolved ADM path"

    User->>Agent: "Create an OpenAPI spec / C4 diagram / Kiro spec / Mermaid graph"
    alt Relevant ADM already exists
        Agent->>Disk: Read existing Open ADM
        Agent->>Agent: Apply requested evolution to ADM model
        Agent->>Spica: spica validate <candidate> (<50ms)
        Spica-->>Agent: Valid (exit 0)
        Agent->>Disk: Write updated ADM to resolved path
        Agent->>Spica: spica build (or spica project-<lens>)
        Spica-->>User: Updated downstream lens (zero drift)
    else No ADM exists yet (Genesis)
        Agent->>Agent: Synthesize candidate ADM in-memory (No Orphan Lenses)
        Agent->>Spica: Pre-flight lint via spica validate (<50ms)
        Spica-->>Agent: Invariant diagnostics / valid model
        alt Interactive clarification is available
            Agent-->>User: Mermaid topology view + 1–2 clarifying questions
            Agent-->>User: "Ratify candidate domain model & project requested lens?"
            User->>Agent: Confirms / clarifies
        else Non-interactive request
            Agent->>Agent: Record provisional assumptions; do not claim ratification
        end
        Agent->>Disk: Persist ADM at resolved path
        Agent->>Spica: spica build (or spica project-<lens>)
        Spica-->>User: Requested lens delivered + immutable ADM anchor
    end
```

### Agent Execution Guidelines

1. **The Inverted Ingestion Axiom (No Orphan Lenses):**
   - You MUST NOT draft an OpenAPI file, C4 diagram, Kiro spec, or Mermaid domain/state diagram in isolation.
   - If no relevant ADM exists, immediately synthesize a candidate Open ADM model in-memory from the user's prompt.
   - If a relevant ADM already exists, evolve the ADM model first rather than hand-editing downstream projected artifacts.
2. **Fast Pre-Flight Invariant Linting (<50ms):**
   - Validate the candidate ADM via `spica validate` (or `npx -y @simway/spica validate`) against a temporary candidate file before surfacing it to the user.
   - Resolve any compiler invariant errors (`E_...`)—such as dangling states, missing `$id`, or ungrounded `requiredState`/`targetState` transitions—before asking for ratification.
3. **Genesis Clarification & Ratification Window:**
   - Prompts for API specs or diagrams are typically underspecified; synthesizing the ADM exposes unhandled states, missing actors, or ambiguous guard conditions.
   - Surface **1–2 high-leverage clarifying questions** alongside a **concise Mermaid topology view** (`graph TD` or `stateDiagram-v2`) summarizing the synthesized domain.
   - End the proposal with the ratification prompt:
     > *"Ratify candidate domain model & project requested lens?"*
   - In a non-interactive run where the user cannot respond, do not wait for ratification. Use clearly labeled provisional assumptions or placeholders for missing system details, validate and project the draft, and report that it needs user review. Never present invented details as confirmed facts.
4. **Deterministic Projection & Permanent Anchor:**
   - Upon confirmation (and incorporating any clarifications), or as a provisional draft in a non-interactive run, write the ADM to the resolved path and remove any temporary candidate scratch file.
   - Run the deterministic projection command so the user immediately receives their requested artifact:
     - **All lenses atomically (recommended):** `spica build "<adm-file>" --out "<projection-dir>"` (or `npx -y @simway/spica build "<adm-file>" --out "<projection-dir>"`)
     - **Targeted lens:**
       - OpenAPI 3.0.3: `spica project-openapi "<adm-file>" -o "<projection-dir>/openapi.json"`
       - C4 Level 1 context: `spica project-c4 "<adm-file>" -o "<projection-dir>/docs/diagrams/system-context.mmd"`
       - Mermaid domain map: `spica project-domain-map "<adm-file>" -o "<projection-dir>/docs/diagrams/domain-map.mmd"`
       - AWS Kiro specs: `spica project-kiro "<adm-file>" -o "<projection-dir>/.kiro/specs/<domain>"`
   - Replace placeholders with the resolved paths. Deliver the projected lens immediately while the ADM remains the mathematically verified source of truth preventing drift across all other lenses.
5. **Evolution Rule (Zero-Drift Updates):**
   - For subsequent requests to add endpoints, states, actors, or diagram nodes, update the resolved ADM, re-run `spica validate`, and re-project with `spica build` (or the targeted `spica project-*` command). Never edit projected outputs manually.

---

## Installation & Setup Tracks

1. **Agent Skill (one-time, human-run):** installs this reusable skill into your AI coding agent (Claude Code, Cursor, OpenClaw, Windsurf).
   ```bash
   npx skills add sim-way/spica --skill spica-architect
   ```
2. **Global Standalone CLI (recommended for fast local & agent execution):**
   ```bash
   npm i -g @simway/spica     # or: pnpm add -g @simway/spica
   ```
3. **Project / Developer CLI (durable, versioned team tooling):** pins the CLI as a devDependency.
   ```bash
   npm i -D @simway/spica     # or: pnpm add -D @simway/spica
   ```
4. **Zero-install (ad-hoc):** no local install — invoke with `npx -y @simway/spica <command>` (or `bunx`, `pnpm dlx`).

---

## Verification & Architecture Strategy

Spica enforces mathematical domain soundness via the deterministic `@simway/spica` compiler engine and JSON Schema, **not** through fuzzy prompt-time rule guessing.

Agents operate on two complementary execution paths:

- **Terminal / CLI Mode (Preferred — Node/Bun/pnpm available):**
  Execute `spica validate` (or `npx -y @simway/spica validate`) and projector commands directly in the terminal for sub-second, deterministic invariant enforcement.
- **Browser Studio Mode (Fallback — No Node / Non-JS / Chat-Only):**
  If running in an environment without Node/terminal access (e.g. Python, Go, Rust minimal container, or web chat), author the ADM at the resolved path referencing the schema and generate the 1-click preview link:
  `https://spica.simway.io/#spec=<base64>`
  The browser runs `@simway/spica` client-side, validating invariants and projecting all 5 lenses with **zero Node.js dependencies on the host**.

---

## Operational Execution Protocol (Step-by-Step)

### Step 0: Workspace Tooling Check (Optional)
If terminal access is available, check whether the project is already equipped with Spica tooling:
- If `CLAUDE.md`, `CODEX.md`, `.cursor/rules/spica.mdc`, `.vscode/settings.json`, or `.github/copilot-instructions.md` are absent and the user plans to do recurring Spec-Driven Development in this repository, offer to initialize them:
  > *"Would you like me to bootstrap Spica IDE configurations (`CLAUDE.md`, `CODEX.md`, `.cursor/rules/spica.mdc`, `.vscode/settings.json`, `.github/copilot-instructions.md`) in this project?"*
- To initialize:
  ```bash
  spica init                 # or: npx -y @simway/spica init
  ```
- Do not blindly overwrite existing files; `spica init` safely skips existing configs unless `--force` is passed.

### Step 1: Conversational Elicitation (4-Stage Socratic Discovery)
If the user's intent is incomplete or ambiguous, elicit domain clarity in focused stages:
1. **Stage 1 (System Context):** Identify Actors (human personas) and External Systems (SaaS, payment gateways).
2. **Stage 2 (Aggregates & Boundaries):** Identify high-cohesion Aggregates and Root Entities.
3. **Stage 3 (Lifecycle States & Commands):** Map out valid states and actions that transition between them.
4. **Stage 4 (Invariants & Business Rules):** Identify guard constraints (e.g., *"Cannot borrow if unpaid fees > $10"*).

- **The Anti-Tech-Leakage Mandate (Strict Tech-Agnosticism):**
  - You must **NEVER** ask the user what database (SQL/NoSQL/Postgres/Mongo), backend framework (Spring Boot, Express, FastAPI), ORM, network protocol, or port they want to use. Technical architecture belongs downstream to the compiler and multi-lens projectors, never inside the Open ADM model.
  - **Actively Abstract User Technical References:** If the user mentions infrastructure or technical implementation details (e.g. *"Use Postgres tables and Redis caching for book checkout"*), you must actively translate and abstract their intent into pure domain primitives:
    - Model an Aggregate (e.g. `BookLoan`) with explicit lifecycle states (`Active`, `Overdue`, `Returned`).
    - Define the Command (`CheckoutBook`) with state guards (`Book.state == Available`).
    - Discard the transient database, caching, and infrastructure references entirely.
- **Grounded Modeling:** Do not invent actors, aggregates, entities, states, commands, or business rules to fill gaps. Ask focused questions when domain details are ambiguous, and include only concepts supported by the user's requirements or existing code.

### Step 2: Author the Open ADM Model on Disk

> **Blank ADM Shell:** Create the metadata-only ADM file with:
> ```bash
> spica new "<domain>" --out "<adm-file>"
> ```
> Replace the placeholders with the domain name and resolved ADM file path. This emits only the canonical `$schema`, `specVersion`, timestamp, domain name, and an empty `aggregates` array. It does not invent domain elements. Add only concepts grounded in elicited requirements; use `--force` and `--json` for non-interactive control (agents/CI).

Immediately save the domain model as a valid Open ADM JSON file at the resolved ADM path, referencing the canonical JSON schema and root envelope. Structure the document using the domain concepts elicited from the user (replace placeholders with the domain's ubiquitous language):

```json
{
  "$schema": "https://spica.simway.io/schema/adm.json",
  "specVersion": "0.0.0",
  "author": "<AuthorOrAgentName>",
  "createdAt": "<ISO-8601 UTC timestamp, e.g. 2026-11-15T00:00:00Z>",
  "domainName": "<DomainNameInPascalCase>",
  "systemName": "<HumanReadableSystemTitle>",
  "systemDescription": "<HighLevelSystemPurposeAndBoundarySummary>",
  "actors": [
    {
      "name": "<PrimaryActorRole>",
      "description": "<WhoThisHumanUserIsAndWhatTheyDo>"
    }
  ],
  "externalSystems": [
    {
      "name": "<ExternalSystemName>",
      "description": "<ThirdPartyServiceOrUpstreamSystem>",
      "relationship": "<IntegrationProtocolOrRelationship>"
    }
  ],
  "aggregates": [
    {
      "name": "<AggregateName>",
      "rootEntity": "<RootEntityName>",
      "states": [
        "<InitialState>",
        "<ActiveState>",
        "<TerminalState>"
      ],
      "entities": [
        {
          "name": "<RootEntityName>",
          "fields": [
            { "name": "$id", "type": "string", "required": true },
            { "name": "<field1>", "type": "string", "required": true },
            { "name": "<field2>", "type": "number", "required": true }
          ]
        }
      ],
      "commands": [
        {
          "name": "<CreationCommandName>",
          "actor": "<PrimaryActorRole>",
          "requiredState": "",
          "targetState": "<InitialState>",
          "parameters": [
            { "name": "<field1>", "type": "string", "required": true },
            { "name": "<field2>", "type": "number", "required": true }
          ],
          "isCreation": true
        },
        {
          "name": "<TransitionCommandName>",
          "actor": "<PrimaryActorRole>",
          "requiredState": "<InitialState>",
          "targetState": "<ActiveState>",
          "parameters": []
        }
      ]
    }
  ]
}
```

### Step 3: Invariant Verification

#### Option A: Terminal / CLI Mode (Preferred when terminal tool exists)
Run the validator (prefers locally or globally installed `spica`, falls back to `npx`):
```bash
spica validate "<adm-file>"
# or zero-install:
npx -y @simway/spica validate "<adm-file>"
```
Replace `<adm-file>` with the resolved ADM path.
*(Also supports `bunx --bun @simway/spica validate` or `pnpm dlx @simway/spica validate`).*
- If the CLI reports errors (`E_...`), resolve the exact invariant violation reported by the compiler and re-validate until green.
- To inspect spec rules offline: run `spica spec` or `spica explain <topic>` (e.g. `spica explain aggregates`).

#### Option B: Browser Studio Mode (When CLI / Node is unavailable)
If operating in an environment without Node/terminal tools (e.g., Python/Go dev container, web chat, air-gapped terminal):
- Encode the model JSON into a Base64 string.
- Provide the 1-click preview link:
  `👉 [Open & Validate in Spica Studio](https://spica.simway.io/#spec=<base64>)`
- Spica Studio runs the full `@simway/spica` engine client-side in the user's browser, providing instant visual feedback and error callouts without local packages.

### Step 4: Multi-Lens Projection

#### Primary Post-Edit Loop: `spica build` (Atomic)
In an Agent-First (AX) workflow, **always run `spica build`** after editing the resolved ADM. It validates invariants and projects **all lenses atomically** in a single deterministic pass — eliminating the spec drift caused by running the 4 projection commands separately.

```bash
spica build "<adm-file>" --out "<projection-dir>"
# or zero-install:
npx -y @simway/spica build "<adm-file>" --out "<projection-dir>"
```

- **Gate 1 (Validate):** Runs `validateAdm` first. On any invariant failure, it prints diagnostics and exits `1` immediately — no artifacts are emitted.
- **Gate 2 (Project all lenses):** When valid, it emits everything to standard paths under the resolved `<projection-dir>`:
  - `openapi.json` — OpenAPI 3.0.3 contract
  - `.kiro/specs/<domain>/requirements.md`, `design.md`, `tasks.md` — AWS Kiro agentic specs
  - `docs/diagrams/system-context.mmd` — C4 Level 1 context diagram
  - `docs/diagrams/domain-map.mmd` — topological aggregate map (`graph TD`)
  - `docs/diagrams/class-diagram.mmd`, `state-machine.mmd` — UML class & state lifecycle
  - `docs/canvas/aggregate-canvas.md` — DDD Crew Aggregate Canvas

#### With CLI:
* **AWS Kiro Agentic Specs (.kiro/specs/):**
  ```bash
  spica project-kiro "<adm-file>" -o "<projection-dir>/.kiro/specs/<feature>"
  # or zero-install:
  npx -y @simway/spica project-kiro "<adm-file>" -o "<projection-dir>/.kiro/specs/<feature>"
  ```
* **OpenAPI 3.0 Contract:**
  ```bash
  spica project-openapi "<adm-file>" -o "<projection-dir>/openapi.json"
  # or zero-install:
  npx -y @simway/spica project-openapi "<adm-file>" -o "<projection-dir>/openapi.json"
  ```
* **Generate 1-Click Interactive Browser Link:**
  ```bash
  spica share "<adm-file>"
  # or zero-install:
  npx -y @simway/spica share "<adm-file>"
  ```

#### Without CLI:
- Users open the Spica Studio link (`https://spica.simway.io/#spec=...`) to download `.kiro/specs/`, `openapi.json`, or Mermaid diagram SVGs directly via the web UI.

### Step 5: Deliver Output to Human
Always present the user with:
1. Summary of validated aggregates, states, and commands.
2. File paths of generated `.kiro/specs/` or `openapi.json`.
3. The clickable live preview URL:
   `👉 [Open in Spica Studio](https://spica.simway.io/#spec=...)` so they can visually inspect the Mermaid diagram and C4 context in their browser.
