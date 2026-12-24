/**
 * Inlined IDE Tooling Templates for `spica init`.
 *
 * Inlining these templates directly in TypeScript makes `@simway/spica` 100% self-contained,
 * eliminating runtime disk lookups, candidate path resolution, and filesystem copy dependencies.
 */

const ARTIFACT_LOCATION_INSTRUCTIONS = `## Resolve Artifact Locations

- Honor explicit user-requested paths first. Before writing, inspect \`SPICA_OUTPUT_DIR\`; do not assume it is unset. For example, run \`node -e "console.log(JSON.stringify({ SPICA_OUTPUT_DIR: process.env.SPICA_OUTPUT_DIR ?? null }))"\`.
- If set, use this directory for the ADM and projections; resolve relative paths against the project working directory. An empty value is an error. When using an existing model from elsewhere, write an updated copy to the configured directory without modifying the original.
- Otherwise, use an existing model's path; for a new model, run \`npx -y @simway/spica new "<domain>" --json\` and use the returned \`path\`. This creates a blank ADM shell only; add domain concepts grounded in user requirements before projecting.
- Replace \`<adm-file>\` and \`<projection-dir>\` in commands with the resolved paths. Write directly to those paths: the environment variable does not redirect file writes, and explicit output options override it.
`;

export const CLAUDE_CODE_TEMPLATE = `# Spica Architecture & Spec-Driven Development (SDD) Guide for Claude Code

When the user asks to plan a new feature, design state machines or entity lifecycles, establish API contracts, refactor complex business logic, or create/update **any downstream architectural lens** (OpenAPI specs, C4 diagrams, AWS Kiro specs, Mermaid domain/state diagrams):

${ARTIFACT_LOCATION_INSTRUCTIONS}

## Lens-Triggered ADM Genesis & Evolution Doctrine (No Orphan Lenses)

- **Never draft downstream lenses in isolation:** If the user asks for an OpenAPI spec, C4 diagram, AWS Kiro spec, or Mermaid domain/state diagram, you MUST NOT write a standalone \`openapi.json\`, \`.mmd\`, or \`.kiro/specs/\` file from scratch.
- **Genesis (when \`<adm-file>\` is missing):**
  1. Synthesize a candidate Open ADM model in-memory first.
  2. Run fast pre-flight invariant linting via \`npx -y @simway/spica validate\` (e.g. against a temporary candidate file) and fix any \`E_...\` errors before presenting it.
  3. Surface 1–2 high-leverage clarifying questions alongside a concise Mermaid topology view, and prompt: *"Ratify candidate domain model & project requested lens?"*
  4. Upon ratification, persist \`<adm-file>\` to disk and project deterministically via \`npx -y @simway/spica build "<adm-file>"\` (or \`project-openapi\`, \`project-c4\`, \`project-domain-map\`, \`project-kiro\`).
- **Evolution (when \`<adm-file>\` already exists):** Update \`<adm-file>\` first, re-run \`npx -y @simway/spica validate "<adm-file>"\`, and re-project via \`npx -y @simway/spica build\` — never hand-edit projected lens outputs.

**Open ADM Root Envelope (scaffold this first):**
Every Open ADM document opens with a root envelope carrying spec metadata. Headless agents must include these fields or validation rejects the document:
   - specVersion — Open ADM document standard version (default "0.0.0").
   - author — optional attribution for who authored the ADM.
   - createdAt — ISO-8601 UTC creation timestamp (e.g. 2026-11-10T07:00:00Z).
   - domainName — the domain identifier.

   Minimal skeleton:

    {
      "specVersion": "0.0.0",
      "author": "your-name",
      "createdAt": "2026-11-10T07:00:00Z",
      "domainName": "MyDomain",
      "aggregates": []
    }

0. **Bootstrap the Workspace (if needed):**
   - If the repository lacks Spica tooling (\`CLAUDE.md\`, \`CODEX.md\`, \`.cursor/rules/spica.mdc\`, \`.vscode/settings.json\`, \`.github/copilot-instructions.md\`), run:
     \`\`\`bash
     npx -y @simway/spica init
     \`\`\`
   - For durable team tooling, offer \`npm i -D @simway/spica\` (or \`pnpm add -D @simway/spica\`).
   - Always invoke the CLI zero-prompt with \`npx -y @simway/spica ...\` in headless/agent subshells.

1. **Follow the Spica SDD Protocol:**
   - Elicit Actors, External Systems, Aggregate Roots, State Lifecycles, and Commands.
   - Model state transitions explicitly: commands declare \`requiredState\` and \`targetState\`.
   - Reference the canonical schema: \`"$schema": "https://spica.simway.io/schema/adm.json"\`.

2. **Validate Before Implementing:**
   - Save the ratified model as \`<adm-file>\`.
   - Run the zero-install validator:
     \`\`\`bash
     npx -y @simway/spica validate "<adm-file>"
     \`\`\`
   - If invariant violations are reported, resolve them before generating code or specs.
   - Tip: create a blank ADM shell with \`npx -y @simway/spica new "<domain>" --json\` (returns the model path and neutral metadata; add domain elements from the user's requirements before projecting; use --out and --force for non-interactive agent/CI control).

3. **Project Turnkey Specs & Lenses:**
   - To validate and project all lenses atomically (OpenAPI, Kiro, C4, Domain Map, Class, State Machine, DDD Canvas):
     \`\`\`bash
     npx -y @simway/spica build "<adm-file>"
     \`\`\`
   - Or project an individual lens:
     \`\`\`bash
     npx -y @simway/spica project-kiro "<adm-file>" -o "<projection-dir>/.kiro/specs/<domain>"
     npx -y @simway/spica project-openapi "<adm-file>" -o "<projection-dir>/openapi.json"
     npx -y @simway/spica project-c4 "<adm-file>" -o "<projection-dir>/docs/diagrams/system-context.mmd"
     npx -y @simway/spica project-domain-map "<adm-file>" -o "<projection-dir>/docs/diagrams/domain-map.mmd"
     \`\`\`
   - To generate a 1-click live visual preview link for the human:
     \`\`\`bash
     npx -y @simway/spica share "<adm-file>"
     \`\`\`

4. **Deliverables:**
   - Report the validation status, link to \`<adm-file>\` and the generated lens files (\`.kiro/specs/\`, \`openapi.json\`, or Mermaid diagrams), and provide the \`https://spica.simway.io/#spec=...\` live diagram URL to the user.
`;

export const CODEX_TEMPLATE = `# Spica Architecture & Spec-Driven Development (SDD) Guide for OpenAI Codex

When the user asks to plan a new feature, design state machines or entity lifecycles, establish API contracts, create/update **any downstream architectural lens** (OpenAPI specs, C4 diagrams, AWS Kiro specs, Mermaid domain/state diagrams), or implement business logic against a Spica Open ADM model:

${ARTIFACT_LOCATION_INSTRUCTIONS}

## Lens-Triggered ADM Genesis & Evolution Doctrine (No Orphan Lenses)

- **Never draft downstream lenses in isolation:** Do NOT generate standalone \`openapi.json\`, \`.mmd\` diagrams, or \`.kiro/specs/\` files without anchoring them to a validated Open ADM model.
- **Genesis (when \`<adm-file>\` is missing):**
  1. Synthesize a candidate Open ADM model in-memory first.
  2. Run fast pre-flight invariant linting via \`npx -y @simway/spica validate\` (e.g. against a temporary candidate file) and fix any invariant errors.
  3. Present a concise Mermaid topology view with 1–2 high-leverage clarifying questions and ask: *"Ratify candidate domain model & project requested lens?"*
  4. Once ratified, write \`<adm-file>\` to disk and project deterministically with \`npx -y @simway/spica build "<adm-file>"\` (or \`project-openapi\`, \`project-c4\`, \`project-domain-map\`, \`project-kiro\`).
- **Evolution (when \`<adm-file>\` already exists):** Modify \`<adm-file>\` first, re-validate, and re-project — never hand-edit projected outputs.

**Open ADM Root Envelope (scaffold this first):**
Every Open ADM document opens with a root envelope carrying spec metadata. Headless agents must include these fields or validation rejects the document:
   - specVersion — Open ADM document standard version (default "0.0.0").
   - author — optional attribution for who authored the ADM.
   - createdAt — ISO-8601 UTC creation timestamp (e.g. 2026-11-10T07:00:00Z).
   - domainName — the domain identifier.

   Minimal skeleton:

    {
      "specVersion": "0.0.0",
      "author": "your-name",
      "createdAt": "2026-11-10T07:00:00Z",
      "domainName": "MyDomain",
      "aggregates": []
    }

0. **Bootstrap the Workspace (if needed):**
   - If the repository lacks Spica tooling (\`CLAUDE.md\`, \`CODEX.md\`, \`.cursor/rules/spica.mdc\`, \`.vscode/settings.json\`, \`.github/copilot-instructions.md\`), run:
     \`\`\`bash
     npx -y @simway/spica init
     \`\`\`
   - For durable team tooling, offer \`npm i -D @simway/spica\` (or \`pnpm add -D @simway/spica\`).
   - Always invoke the CLI zero-prompt with \`npx -y @simway/spica ...\` in headless/agent subshells.

1. **Follow the Spica SDD Protocol:**
   - Elicit Actors, External Systems, Aggregate Roots, State Lifecycles, and Commands.
   - Model state transitions explicitly: commands declare \`requiredState\` and \`targetState\`.
   - Reference the canonical schema: \`"$schema": "https://spica.simway.io/schema/adm.json"\`.

2. **Validate Before Implementing:**
   - Save the ratified model as \`<adm-file>\`.
   - Run the zero-install validator:
     \`\`\`bash
     npx -y @simway/spica validate "<adm-file>"
     \`\`\`
   - If invariant violations are reported, resolve them before writing any code.
   - Tip: create a blank ADM shell with \`npx -y @simway/spica new "<domain>" --json\` (returns the model path and neutral metadata; add domain elements from the user's requirements before projecting; use --out and --force for non-interactive agent/CI control).

3. **Project Turnkey Specs & Lenses for Test-Driven Implementation:**
   - Validate and project all lenses atomically:
     \`\`\`bash
     npx -y @simway/spica build "<adm-file>"
     \`\`\`
   - Or project targeted lenses:
     - AWS Kiro IDE specs (requirements + design + traceable task checklist):
       \`\`\`bash
       npx -y @simway/spica project-kiro "<adm-file>" -o "<projection-dir>/.kiro/specs/<domain>"
       \`\`\`
     - OpenAPI 3.0 contract for API-level tests:
       \`\`\`bash
       npx -y @simway/spica project-openapi "<adm-file>" -o "<projection-dir>/openapi.json"
       \`\`\`
     - C4 Level 1 or Domain Map Mermaid diagrams:
       \`\`\`bash
       npx -y @simway/spica project-c4 "<adm-file>" -o "<projection-dir>/docs/diagrams/system-context.mmd"
       npx -y @simway/spica project-domain-map "<adm-file>" -o "<projection-dir>/docs/diagrams/domain-map.mmd"
       \`\`\`

4. **Implement with TDD Against Projected Invariants:**
   - Write a failing test first for every command handler, asserting its state-transition pre-condition (\`requiredState\`) and post-condition (\`targetState\`).
   - Respect the projected invariants: a command MUST NOT be accepted from a state other than \`requiredState\`, and MUST transition the aggregate to exactly \`targetState\`.
   - Treat \`<adm-file>\`, \`.kiro/specs/\`, and \`openapi.json\` as the source of truth for contracts; update the ADM and re-project whenever behavior changes.

5. **Deliverables:**
   - Report the validation status, the generated spec paths, and your test results.
   - Provide the 1-click live preview URL for the human:
     \`\`\`bash
     npx -y @simway/spica share "<adm-file>"
     \`\`\`
`;

export const VSCODE_SETTINGS_TEMPLATE = `{
  "$schema": "vscode://schemas/settings/workspace",
  "json.schemas": [
    {
      "fileMatch": ["*.adm.json"],
      "url": "https://spica.simway.io/schema/adm.json"
    }
  ]
}
`;

export const COPILOT_INSTRUCTIONS_TEMPLATE = `# Spica Spec-Driven Development Instructions

${ARTIFACT_LOCATION_INSTRUCTIONS}

Use Spica Open ADM as the source of truth for business-domain behavior. Keep the model in \`<adm-file>\`, with this root envelope:

\`\`\`json
{
  "specVersion": "0.0.0",
  "domainName": "MyDomain",
  "aggregates": []
}
\`\`\`

## Lens-Triggered ADM Genesis & Evolution (No Orphan Lenses)

- Whenever the user asks for **any downstream architectural lens, contract, or diagram** (OpenAPI spec, C4 diagram, AWS Kiro spec, or Mermaid domain/state diagram), **DO NOT** draft it as a standalone isolated file.
- **Genesis (when \`<adm-file>\` does not exist yet):**
  1. Synthesize a candidate Open ADM model in-memory first and pre-flight check it with \`npx -y @simway/spica validate\`.
  2. Surface 1–2 high-leverage clarifying questions alongside a concise Mermaid topology view and ask: *"Ratify candidate domain model & project requested lens?"*
  3. Upon confirmation, persist \`<adm-file>\` and project the requested lens deterministically via \`npx -y @simway/spica build\` (or \`project-openapi\`, \`project-c4\`, \`project-domain-map\`, \`project-kiro\`).
- **Evolution:** When \`<adm-file>\` already exists, update the ADM first, re-run \`npx -y @simway/spica validate "<adm-file>"\`, and re-project with \`npx -y @simway/spica build\` rather than hand-editing projected artifacts.

## Model First

- For new business capabilities, model actors, aggregates, commands, lifecycle states, and invariants in the ADM before implementing runtime code.
- When asked to explain, refactor, or add features to existing business logic, first extract or update the ADM from the existing schemas, enums, and services. Keep business concepts and rules; filter out persistence-only details such as database row IDs, timestamps, and storage-specific fields unless they represent domain behavior.
- Preserve the existing domain model and update it when the requested behavior changes. Do not invent business rules or state transitions that are not grounded in the code or confirmed requirements.
- Use the canonical schema: \`"$schema": "https://spica.simway.io/schema/adm.json"\`.

## Verify the Model

Before implementing code, validate the model and generate its projections:

\`\`\`bash
npx -y @simway/spica validate "<adm-file>"
npx -y @simway/spica build
\`\`\`

Resolve validation errors before proceeding. Review the projected state transitions and invariants as the implementation contract.

## Implement Against Projected Behavior

- Implement runtime code and tests strictly against modeled command transitions: each command's \`requiredState\` is its precondition and \`targetState\` is its resulting state.
- Cover rejected transitions and domain invariants in tests; do not accept a command from a state other than its \`requiredState\` or transition to a different state than its \`targetState\`.
- If the requested behavior is not represented in the model, update the ADM and regenerate projections before changing runtime behavior.
- Re-run validation and build after changing the ADM, and run the relevant project tests after implementation.
`;

export const CURSOR_RULE_TEMPLATE = `---
description: Enforce Spica Lens-Triggered ADM Genesis & Evolution Doctrine and Spec-Driven Development for OpenAPI, C4, Kiro, Mermaid, and domain modeling tasks.
globs:
alwaysApply: true
---

# Spica Spec-Driven Development & Lens-Triggered ADM Genesis Rule

${ARTIFACT_LOCATION_INSTRUCTIONS}

Use Spica Open ADM (\`<adm-file>\`) as the single machine-verifiable source of truth for business-domain behavior, API contracts, and architectural diagrams.

## 1. Lens-Triggered ADM Genesis (No Orphan Lenses)

Whenever the user asks for **any downstream architectural lens, contract, or diagram**—including OpenAPI specs (\`openapi.json\`), C4 context diagrams, AWS Kiro specs (\`.kiro/specs/\`), or Mermaid domain/state/class diagrams:

1. **Do NOT draft orphan lenses:** Never write standalone \`openapi.json\`, \`.mmd\`, or \`.kiro/specs/\` files in isolation.
2. **Synthesize & Pre-Flight Validate:** If \`<adm-file>\` does not exist, synthesize a candidate Open ADM model in-memory first and validate it with \`npx -y @simway/spica validate\` (e.g. via a temporary candidate file), resolving any \`E_...\` invariant errors.
3. **Clarify & Ratify:** Present a concise Mermaid topology view alongside 1–2 high-leverage clarifying questions, and prompt: *"Ratify candidate domain model & project requested lens?"*
4. **Persist & Project Deterministically:** Upon confirmation, save \`<adm-file>\` and run \`npx -y @simway/spica build "<adm-file>"\` (or \`project-openapi\`, \`project-c4\`, \`project-domain-map\`, \`project-kiro\`).

## 2. Continuous Evolution (Zero Drift)

- When \`<adm-file>\` already exists and the user requests changes to endpoints, workflows, states, or diagrams, update \`<adm-file>\` first, re-run \`npx -y @simway/spica validate "<adm-file>"\`, and re-project via \`npx -y @simway/spica build\`.
- Never hand-edit projected outputs (\`openapi.json\`, \`docs/diagrams/*.mmd\`, \`.kiro/specs/\`).

## 3. Open ADM Envelope & Invariant Rigor

- Include the canonical root envelope: \`"$schema": "https://spica.simway.io/schema/adm.json"\`, \`specVersion\`, \`author\`, \`createdAt\`, \`domainName\`, and \`aggregates\`.
- Model non-anemic aggregates with explicit \`states\`, \`rootEntity\` (with \`$id\`), and commands declaring \`requiredState\` and \`targetState\`.
`;
