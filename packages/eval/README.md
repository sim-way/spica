# Spica AX Evaluation

This package uses Promptfoo to run Claude Code, Cursor Agent, and Codex CLI
against Spica domain-modeling scenarios. Each invocation gets its own directory
under `.spica-eval/runs/`; the evaluator scores the resulting ADM, validation,
required lifecycle states, and generated projection deterministically.

## Run

From the repository root:

```powershell
pnpm --filter @simway/spica-eval eval
```

By default this runs every benchmark scenario with all three agents. That can
make many paid LLM calls. Start with one scenario using
`SPICA_EVAL_SCENARIO=scenario-1.1-openapi-billing-detailed` to limit the run.
In PowerShell:

```powershell
$env:SPICA_EVAL_SCENARIO = "scenario-1.1-openapi-billing-detailed"
pnpm --filter @simway/spica-eval eval
```

To run one agent, pass Promptfoo's provider filter:

```powershell
pnpm --filter @simway/spica-eval eval -- --filter-providers claude
```

Promptfoo CLI options can be passed through the package script. Promptfoo
telemetry and update checks are disabled by default.

The agent CLIs must be installed and authenticated. Defaults are `claude -p`,
`agent -p` (Cursor Agent), and `codex exec --full-auto`. Override an executable
with `SPICA_EVAL_<AGENT>_BIN` or its argument vector with
`SPICA_EVAL_<AGENT>_ARGS`, where `<AGENT>` is `CLAUDE`, `CURSOR`, or `CODEX`.
Argument overrides must be JSON string arrays; `{{prompt}}` and `{{workspace}}`
are substituted as individual arguments, without a shell.

Other options:

- `SPICA_EVAL_SANDBOX`: output root for run workspaces.
- `SPICA_EVAL_FAIL_UNDER`: per-scenario passing threshold (default `85`).
- `SPICA_EVAL_AGENT_TIMEOUT_MS`: agent timeout (default 15 minutes).

## Safety and CI

The provider launches the configured local executable with the current
environment and credentials, in a per-scenario working directory. This is not
an OS-level security sandbox: coding agents may access anything permitted to
the current account. Use trusted prompts and agent CLIs, and use a disposable
container or VM for stronger isolation. Unit tests use local fixtures and do
not invoke an agent or contact an LLM.
