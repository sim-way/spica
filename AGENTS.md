# AGENTS.md: Autonomous Coding Agent Operating Contract

> **Machine-Executable Rails for AI Agents Developing Spica**
>
> This document establishes the strict build, test, schema, and verification gates that autonomous AI coding agents (Gaudí, Claude Code, Cursor, Codex, GitHub Copilot) MUST follow when contributing to `sim-way/spica`.

---

## Table of Contents

1. [Monorepo Structure & Package Boundaries](#monorepo-structure--package-boundaries)
2. [Build & Verification Gates](#build--verification-gates)
3. [Schema & Validator Lockstep](#schema--validator-lockstep)
4. [Trojan Horse UX Rails](#trojan-horse-ux-rails)
5. [Git & Conventional Commit Protocols](#git--conventional-commit-protocols)
6. [Machine-Readable Validation Checklist](#machine-readable-validation-checklist)

---

## Monorepo Structure & Package Boundaries

### Core Principles

#### 1. **Zero-Runtime-Dependency Invariant**

The root `@simway/spica` package (`packages/core/`) MUST maintain **zero runtime dependencies**:

- ✅ **Allowed:** Zod (schema validation, vendored)
- ✅ **Allowed:** Internal packages (`@simway/spica-mcp`)
- ❌ **Forbidden:** External npm packages (axios, lodash, express, etc.)
- ❌ **Forbidden:** Native bindings (node-gyp, WASM)
- ❌ **Forbidden:** System dependencies (C++, Rust compilation)

**Why:** Spica's Open ADM IR must run on any platform (browsers, CLI, Windows/Mac/Linux) without compilation overhead or supply-chain attack surface.

**Enforcement:** Every `pnpm install` and `pnpm build` will reject the monorepo if `packages/core/package.json` lists new runtime dependencies.

---

#### 2. **Pure Functional Projectors**

All projector modules (`*Projector.ts`, `*Parser.ts`) MUST be pure functions:

```typescript
// ✅ CORRECT: Pure function (no I/O side-effects)
export function diagramProjector(ast: AstRoot): string {
  // Deterministic mapping from AST to Mermaid syntax
  return renderDiagram(ast);
}

// ❌ WRONG: I/O side-effect (fetches from network)
export function diagramProjector(ast: AstRoot): string {
  const config = await fetch("https://config.example.com"); // 🚫 Forbidden
  return renderDiagram(ast, config);
}
```

**Why:** Deterministic projections enable offline-first workflows, caching, and reproducible builds.

**Enforcement:** Code review and lint rules detect I/O operations (`fetch`, `fs`, network calls) in projector modules.

---

#### 3. **Inlined Templates & Default Values**

All project templates, defaults, and seed data MUST be inlined into TypeScript files (`defaultTemplate.ts`, `initTemplates.ts`):

- ✅ **Store templates in:** `packages/core/src/defaultTemplate.ts`, `packages/core/src/initTemplates.ts`
- ❌ **Do NOT create:** External `.json`, `.yaml`, or `.hbs` template files

**Why:** Keeps vendored binaries small and templates directly testable.

**Enforcement:** Every new template addition must register in `src/initTemplates.ts` with corresponding tests.

---

### Package Organization

```
spica/
├── packages/
│   ├── core/              # @simway/spica: Open ADM Zod schema, validator, CLI, projectors
│   │   ├── src/
│   │   │   ├── schema.ts                   # Zod types (NEVER mutate without validator sync)
│   │   │   ├── admValidator.ts              # Deterministic AST validation & invariants
│   │   │   ├── cli.ts                       # CLI entry point (spica command)
│   │   │   ├── *Projector.ts                # Pure functions: AST → diagram/contract/canvas
│   │   │   ├── defaultTemplate.ts           # Inlined default ADM template
│   │   │   ├── initTemplates.ts             # Inlined seed domain models
│   │   │   └── index.ts                     # Main exports
│   │   ├── schemas/
│   │   │   └── adm.json                     # Generated JSON Schema (read-only)
│   │   ├── test/
│   │   │   ├── *.test.ts                    # Unit tests (Vitest)
│   │   │   └── snapshots/                   # Projector output snapshots
│   │   └── package.json                     # Zero runtime dependencies
│   └── mcp/               # @simway/spica-mcp: Model Context Protocol server (Planned)
├── apps/
│   └── web/               # Spica Studio: Interactive web canvas (Vite + React)
├── skills/
│   └── spica-architect/   # DDD domain modeling skill for LLMs
└── prompts/
    └── spica-architect.md # Socratic DDD conversation prompt
```

---

## Build & Verification Gates

### Pre-Commit Gates (Mandatory)

Every agent contribution MUST pass the following checks **before committing**:

```bash
# Install workspace dependencies
pnpm install

# Type-check all packages
pnpm typecheck

# Run all test suites
pnpm test

# Build all packages
pnpm build
```

**Exit Criteria:**
- ✅ All type errors resolved
- ✅ All unit tests passing (`pnpm test` → 0 failures)
- ✅ All artifacts generated (`.js`, `.d.ts`, schema JSON)

**Enforcement:**
- Pull requests MUST have passing CI checks
- Agents cannot merge without CI-green status
- Failed builds block PR merge

---

### Individual Package Commands

For incremental development (optional during local iteration, but final commit must pass full suite):

```bash
# Type-check a single package
pnpm -C packages/core typecheck

# Run tests in a single package
pnpm -C packages/core test

# Build a single package
pnpm -C packages/core build

# Watch mode (interactive development)
pnpm -C packages/core test -- --watch
```

---

### Zero-Tolerance Failure Rules

Any of the following fails the entire build:

| Failure | Consequence | Remediation |
| :--- | :--- | :--- |
| TypeScript compilation errors | ❌ Build fails | Fix all type errors; use `pnpm typecheck` |
| Unit test failures | ❌ Build fails | Make tests pass or add new test cases |
| Missing schema sync | ❌ Build fails | Regenerate schema: `node scripts/generate-schema.mjs` |
| External dependencies in `packages/core` | ❌ Build fails | Move to separate package or inline as pure function |
| `ast.ts` → `admValidator.ts` desync | ❌ Build fails | Update validator when schema changes (§ Schema Lockstep) |

---

## Schema & Validator Lockstep

### The Golden Rule

**When you modify `packages/core/src/schema.ts`, you MUST synchronously update `packages/core/src/admValidator.ts` with matching invariant rules.**

Spica's Open ADM relies on **deterministic, synchronized schema & validation**. Any schema drift causes cascading failures across all projectors.

---

### How Schema Mutations Trigger Validator Mutations

#### Scenario 1: Adding a New Field

**Before:**
```typescript
// schema.ts
export const EntityNodeSchema = z.object({
  name: z.string(),
  fields: z.array(FieldNodeSchema),
});
```

**After (Schema Change):**
```typescript
// schema.ts
export const EntityNodeSchema = z.object({
  name: z.string(),
  fields: z.array(FieldNodeSchema),
  lifecycle: z.enum(["Stateless", "StatefulAggregate"]).optional(), // 🆕 NEW FIELD
});
```

**Required (Validator Mutation):**
```typescript
// admValidator.ts
export function validateEntity(entity: EntityNode, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  
  if (!entity.name || entity.name.trim() === "") {
    errors.push({
      code: "ENTITY_NAME_REQUIRED",
      path: `${path}.name`,
      message: "Entity name must not be empty",
    });
  }

  // 🆕 NEW RULE: If lifecycle is StatefulAggregate, entity must have state machine
  if (entity.lifecycle === "StatefulAggregate" && !hasStateMachine(entity)) {
    errors.push({
      code: "STATEFUL_AGGREGATE_REQUIRES_STATE_MACHINE",
      path: `${path}.lifecycle`,
      message: "StatefulAggregate entities must define a state machine (see docs)",
      hint: "Add a 'states' field with allowed state transitions",
    });
  }

  return errors;
}
```

---

#### Scenario 2: Changing Field Cardinality

**Before:**
```typescript
// schema.ts - single reference
export const RelationshipNodeSchema = z.object({
  target: z.string(),
  cardinality: z.enum(["OneToOne", "OneToMany"]),
});
```

**After (adds ManyToMany):**
```typescript
// schema.ts
export const RelationshipNodeSchema = z.object({
  target: z.string(),
  cardinality: z.enum(["OneToOne", "OneToMany", "ManyToOne", "ManyToMany"]), // 🆕 ManyToOne, ManyToMany
});
```

**Required (Validator Mutation):**
```typescript
// admValidator.ts
if (rel.cardinality === "ManyToMany") {
  // ManyToMany requires explicit junction entity
  if (!model.aggregates.some((agg) => agg.name === `${rel.target}Mapping`)) {
    errors.push({
      code: "MANY_TO_MANY_REQUIRES_MAPPING",
      path: `${path}.cardinality`,
      message: `ManyToMany relationship '${rel.target}' requires a mapping entity '${rel.target}Mapping'`,
      hint: "Create an aggregate with a name ending in 'Mapping'",
    });
  }
}
```

---

### Validation Budget: <50ms Dogfooding Rule

The validator MUST complete in **< 50 milliseconds** on typical models (< 100 entities). This ensures:

- ✅ IDE linting feedback is instant
- ✅ Agent loop cycles are fast
- ✅ No network I/O or async operations
- ✅ Deterministic performance

**Measurement:**
```bash
# Time validator on the canonical dogfood model
time spica validate .spica/spica.adm.json
# Expected: < 50ms
```

**Enforcement:** Every test run measures validator performance. If > 50ms, the test suite warns and PR fails.

---

### Dogfooding via `.spica/spica.adm.json`

Spica itself uses an Open ADM to describe its own domain model (dogfooding). This canonical model at `.spica/spica.adm.json`:

- Exercises all schema features
- Validates schema completeness
- Tests all projectors
- Serves as reference for agents

**Agents MUST:**
1. Validate the dogfood model after any schema changes: `spica validate .spica/spica.adm.json`
2. Regenerate all projections to verify determinism: `spica build .spica/spica.adm.json`
3. Commit any changes to `.spica/spica.adm.json` alongside schema mutations

---

## Trojan Horse UX Rails

### No-Orphan-Lenses Doctrine

When an agent adds a new schema concept, **all projectors must generate output for it**. No silent data loss.

**Example: Adding 'EventSourcing' Aggregate Option**

If you add:
```typescript
// schema.ts
export const AggregateNodeSchema = z.object({
  // ... existing fields ...
  eventSourcing: z.boolean().optional(), // 🆕
});
```

Then **every projector must handle it**:

| Projector | Requirement |
| :--- | :--- |
| **C4 Projector** | Render event-sourced aggregates with distinct icon/color |
| **Domain Map** | Show event stream as separate entity in state lifecycle |
| **DDD Canvas** | Highlight event-sourced aggregates; mark event types |
| **OpenAPI** | Add `GET /aggregates/{id}/events` endpoint for event-sourced models |

**Enforcement:** Projector snapshot tests MUST include event-sourced aggregates. If a projector omits them, tests fail.

---

### Determinism Testing: Snapshot Validation

Every projector output is snapshot-tested:

```bash
pnpm test -- --updateSnapshots  # Only after deliberate schema changes
pnpm test                        # Normal runs: snapshots must match byte-for-byte
```

Agents MUST NOT:
- ❌ Regenerate schemas without updating all snapshots
- ❌ Commit mismatched snapshots
- ❌ Break determinism (e.g., adding timestamps, random ordering)

---

## Git & Conventional Commit Protocols

### Branch Naming

Agents MUST use **kebab-case** descriptive branch names:

```bash
# ✅ CORRECT
git checkout -b feat/schema-event-sourcing
git checkout -b fix/validator-cardinality-check
git checkout -b docs/agents-md-setup
git checkout -b chore/vendor-new-skill

# ❌ WRONG
git checkout -b feature/eventSourcing
git checkout -b bugfix_cardinalityheck
git checkout -b update_docs
```

---

### Conventional Commit Format

All commits MUST follow [Conventional Commits v1.0.0](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<body>

<footer>
```

#### Commit Type

| Type | Use Case | Example |
| :--- | :--- | :--- |
| **feat** | New feature or schema capability | `feat(schema): add eventSourcing aggregate option` |
| **fix** | Bug fix | `fix(validator): enforce OneToMany cardinality check` |
| **docs** | Documentation (README, AGENTS.md, etc.) | `docs(agents): clarify schema lockstep rules` |
| **test** | Add or update tests | `test(projector): add snapshot for event streams` |
| **chore** | Build, deps, tooling | `chore(deps): update Zod to v4.3.6` |
| **refactor** | Code reorganization (no behavior change) | `refactor(projector): extract renderEntity helper` |

#### Scope

The scope indicates which subsystem changed:

- `schema` → `packages/core/src/schema.ts`
- `validator` → `packages/core/src/admValidator.ts`
- `cli` → `packages/core/src/cli.ts`
- `projector` → Any `*Projector.ts` file (specify which: c4, openapi, etc.)
- `parser` → `*Parser.ts` files (DDD Crew, etc.)
- `studio` → `apps/web/`
- `skill` → `skills/spica-architect/`
- `mcp` → `packages/mcp/`

#### Subject Line

- Max 50 characters
- Imperative mood ("add", not "adds" or "added")
- No period at end
- Lowercase first letter

#### Body (Optional)

- Wrapped at 72 characters
- Explain **what** and **why**, not how
- Reference related issues: `Closes #14`

#### Footer

```
Closes #14
Refs #12, #13
Breaking-Change: eventSourcing changes aggregate serialization format
Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
```

---

### Example Commit

```
feat(schema): add eventSourcing aggregate option

Adds `eventSourcing: boolean` field to AggregateNode schema
to support event-sourced aggregates in domain models.

All projectors updated to render event streams:
- C4: event-sourced aggregates marked with distinct icon
- Domain Map: event stream shown as derived entity
- DDD Canvas: event types highlighted
- OpenAPI: /events endpoint added for event-sourced models

Validator enforces dogfooding: .spica/spica.adm.json
regenerated and all tests pass.

Closes #42
Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
```

---

### Pull Request Requirements

Every PR MUST include:

1. **Clear title** matching commit scope: `feat(schema): ...`
2. **Linked issues:** `Closes #<number>` in description
3. **Validation proof:**
   ```
   - [x] pnpm typecheck passed
   - [x] pnpm test passed (all suites)
   - [x] pnpm build passed
   - [x] .spica/spica.adm.json validated
   ```
4. **Schema mutation checklist** (if schema changes):
   ```
   - [x] schema.ts updated
   - [x] admValidator.ts synchronized
   - [x] All 4 projectors updated (C4, Domain Map, DDD, OpenAPI)
   - [x] Snapshots regenerated
   - [x] No breaking schema changes without deprecation plan
   ```
5. **No external dependencies in `packages/core`** (if adding deps, explain why and propose alternative)
6. **Separate issues for unrelated pre-existing problems:** Do not fix unrelated pre-existing issues in a PR. Open a separate issue for each one (linked as `Refs #<number>` if relevant). Fix in-PR only bugs caused by or tightly coupled to the change.

---

## Machine-Readable Validation Checklist

Agents MUST verify this checklist before marking a contribution as "ready for merge":

```python
# AGENTS.md Validation Checklist
# Run this after every code change

checklist = {
    "build_gates": {
        "pnpm_install": False,        # pnpm install succeeded
        "pnpm_typecheck": False,      # pnpm typecheck ← 0 errors
        "pnpm_test": False,           # pnpm test ← all pass
        "pnpm_build": False,          # pnpm build ← artifacts generated
    },
    "package_boundaries": {
        "zero_runtime_deps": False,   # No new runtime deps in packages/core
        "pure_projectors": False,     # No I/O side-effects in *Projector.ts
        "inlined_templates": False,   # All templates in defaultTemplate.ts
    },
    "schema_lockstep": {
        "schema_validator_sync": False,     # schema.ts ↔ admValidator.ts in sync
        "validator_performance": False,     # validate() runs in < 50ms
        "dogfood_validates": False,         # spica validate .spica/spica.adm.json ✓
        "all_projectors_work": False,       # spica build .spica/spica.adm.json ✓
    },
    "trojan_horse": {
        "no_orphan_lenses": False,    # All projectors updated for new schema fields
        "snapshots_updated": False,   # Projector snapshots match new output
    },
    "git_protocol": {
        "branch_kebab_case": False,   # Branch name is kebab-case
        "commits_conventional": False, # All commits follow Conventional Commits
        "pr_linked": False,           # PR linked to issue (Closes #N)
    },
}

# Mark each False → True after verification
# PR is "ready for merge" only when all True
```

---

### Pre-Merge Command Sequence

```bash
# 1. Full workspace validation
pnpm install
pnpm typecheck
pnpm test
pnpm build

# 2. Dogfood validation
spica validate .spica/spica.adm.json
spica build .spica/spica.adm.json

# 3. Git audit
git log --oneline -10              # Verify last 10 commits follow convention
git status                         # No uncommitted changes

# 4. Ready for PR review
gh pr create --title "feat(schema): ..." --body "Closes #14"
```

---

## Appendix: FAQ for Agents

**Q: Can I modify `packages/core/src/schema.ts` without updating the validator?**  
A: **No.** This breaks invariant validation and causes cascading failures. Update both simultaneously.

**Q: What if my schema change is "just adding an optional field"?**  
A: Still no. Even optional fields may have semantic invariants (e.g., if present, must satisfy certain conditions). Think through the validator implications first.

**Q: Can I add an npm package to `packages/core` for convenience?**  
A: **No.** Zero-runtime-dependency is non-negotiable. Inline the utility or move to `packages/mcp`.

**Q: I added a new feature to one projector. Do all 4 need updating?**  
A: **Yes.** No silent data loss (No-Orphan-Lenses Doctrine). If the feature is fundamental (e.g., event sourcing), all projectors must handle it. If it's specific to one projection (e.g., C4 styling), document why others don't need it.

**Q: My tests pass locally but fail in CI. What happened?**  
A: Likely a timing or platform issue. Run the full sequence: `pnpm install && pnpm typecheck && pnpm test && pnpm build`. Revert and try again.

**Q: Can I skip the validator budget test if my model has 500 entities?**  
A: **No.** The validator must stay < 50ms even on large models. Optimize algorithm or split validation into phases.

**Q: What if I disagree with these rules?**  
A: Open an issue in the monorepo with detailed reasoning. These rules are enforced for all agents (human and AI). Rule changes require consensus and a new RFC.

---

## Related Documentation

- [CONTRIBUTING.md](./CONTRIBUTING.md) — Human contributor guide
- [Open ADM Specification](./docs/ADM.md) — Domain model IR format
- [Schema & Validator Reference](./packages/core/README.md) — Zod schema & validator internals
- [Projector Architecture](./docs/PROJECTORS.md) — How projectors work
- [CLI Reference](./packages/core/src/cli.ts) — spica CLI commands

---

**Last Updated:** 2026-12-01  
**Version:** 1.0.0  
**Status:** Active  

For questions or updates, raise an issue in [sim-way/spica](https://github.com/sim-way/spica/issues).
