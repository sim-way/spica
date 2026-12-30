# Contributing to Spica

Thank you for your interest in contributing to **Spica: The Open Meta-Specification for Spec-Driven Development (SDD)**!

Spica is an Apache 2.0 open-source project designed to bridge human domain experts and AI coding agents by providing a single, machine-verifiable source of truth (Open ADM).

---

## 🏛️ Monorepo Architecture

Spica is organized as a lightweight `pnpm` monorepo:

```text
spica/
├── packages/
│   ├── core/              # @simway/spica: Open ADM Zod schema, validator, CLI, and projectors
│   ├── eval/              # @simway/spica-eval: Agent evaluation CLI
│   ├── studio/            # @simway/spica-studio: Reusable React UI
│   └── mcp/               # @simway/spica-mcp: Model Context Protocol server (Planned / TBD)
├── apps/
│   └── web/               # Spica Studio: Interactive web canvas (Vite + React + Mermaid)
├── skills/
│   └── spica-architect/   # AgentSkills standard skill for Claude Code & AI agents
└── prompts/
    └── spica-architect.md # Socratic DDD prompt for LLMs
```

---

## 🛠️ Development Setup

### Prerequisites
- **Node.js:** v20.0.0 or higher (CI runs v22)
- **Package Manager:** `pnpm` v11.2.2 (`npm install --global pnpm@11.2.2`)

### Initial Setup

```bash
# 1. Clone the repository
git clone https://github.com/sim-way/spica.git
cd spica

# 2. Install dependencies across workspace
pnpm install

# 3. Build all packages
pnpm build

# 4. Run test suites
pnpm test
```

### Open ADM workspace files

The hidden `.spica/` directory at a project's root is the default location for
that project's Open ADM source models; it is not a cache or build-output
directory. For example, `spica new Billing` creates the blank
`.spica/Billing.adm.json` envelope without inventing domain elements. Add the
project's actual domain model before relying on its projections. Keep the model
under version control so its domain specification can be reviewed and evolved
with the project.

`spica build` without a file argument discovers a single `.adm.json` file in
`.spica/` first. If none is present, it checks the project root. If there are
multiple models in `.spica/`, pass the intended file explicitly, for example:

```bash
spica build .spica/Billing.adm.json
```

---

## 🧪 Testing & Verification

We enforce strict test coverage and zero-regression rules:

```bash
# Run all unit and projector tests
pnpm test

# Typecheck TypeScript across all packages
pnpm typecheck

# Start Spica Studio locally
pnpm --filter web dev
```

### 🧪 AX Evaluation: Benchmarking AI Agent Capabilities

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

## Package Versioning and Releases

The three publishable npm packages, `@simway/spica`, `@simway/spica-studio`,
and `@simway/spica-eval`, have independent versions. A change to one package
does not automatically require a version bump or publication of the others.
The root workspace and `apps/web` are private and are not npm packages to
publish.

- Version each package according to its own public API and
  [Semantic Versioning](https://semver.org/): patch for compatible fixes,
  minor for compatible functionality, and major for breaking changes. While a
  package is at `0.x`, use a minor bump for breaking changes and a patch bump
  for compatible changes. Use prerelease identifiers for prereleases.
- When a release requires a new core version, publish `@simway/spica` first.
  Update and release a dependent package when its code or declared
  compatibility needs to change; do not bump it solely to match core's version.
  Studio declares core as a peer dependency, so update its peer range when its
  supported core versions change. Eval uses a `workspace:*` runtime dependency:
  use pnpm to pack or publish it so the workspace reference is rewritten to a
  registry version, and inspect the packed manifest before publishing.
- Use `v<version>` tags for core releases; this pattern triggers the existing
  binary release workflow. The tag version must match the core manifest.
  Use `studio-v<version>` and `eval-v<version>` for the other packages so their
  tags do not trigger the core binary workflow.
- Core release tags trigger npm publication and GitHub binary release assets.
  Prereleases use the first prerelease identifier as their npm dist-tag (for
  example, `alpha`); stable releases use `latest` and may update Homebrew.
  Studio and eval publication remains manual. Before publishing, run the
  workspace typecheck, tests, and build, and verify each package's version,
  dependency ranges, and packed contents.
- Configure an npm trusted publisher for `@simway/spica` with GitHub
  organization `sim-way`, repository `spica`, and workflow filename
  `release.yml`; allow direct publishing. The workflow requests an OIDC token
  for trusted publishing. If using the `NPM_TOKEN` fallback instead, the token
  must be permitted to publish without an interactive 2FA prompt.

---

## 📐 Architectural Principles

1. **Format Hegemony & Spec Purity:** Open ADM is a pure domain specification (IR). It must never be polluted with runtime hacks, ORM compromises, or language-specific exhaust.
2. **Deterministic Invariant Validation:** Any additions to the ADM schema must come with corresponding mathematical validators in `@simway/spica` (`admValidator.ts`).
3. **Spec-Driven Projections:** Projections (Kiro, OpenAPI, C4, Mermaid, DDD Crew) must be deterministic and pure functions of the validated ADM AST.

---

## 📬 Submitting a Pull Request

1. Before authoring a PR for a bug or feature, identify an open tracked issue. If
   one does not exist, open it first to document the problem and scope.
2. Fork the repo and create a feature branch (`git checkout -b feat/your-feature-name`).
3. Ensure all tests and typechecks pass (`pnpm test && pnpm typecheck`).
4. Write clean, conventional commit messages (`feat: ...`, `fix: ...`, `docs: ...`).
5. Keep each PR scoped to its own change. If you find an unrelated pre-existing problem, open a separate issue for it instead of fixing it in your PR (unless it is caused by or tightly coupled to your change).
6. Push your branch and open a Pull Request against `main`. Every PR must link
   its tracked issue with `Closes #<ID>` or `Fixes #<ID>` before merging so the
   issue is closed when the work lands. Use `None (autonomous maintenance)` only
   for autonomous maintenance that is not tied to an issue. Complete the
   repository's PR template and pre-flight verification checklist.

---

## ⚖️ License & Attribution

By contributing to Spica, you agree that your contributions will be licensed under the **Apache License, Version 2.0**.
