# Spica AX Evaluation

This package uses Promptfoo to test how Claude Code, Cursor Agent, Codex CLI,
and GitHub Copilot use Spica in a concrete project. The project directory you
run the command from is the evaluation target: each agent inspects and works
directly in that project while completing the fixed domain-modeling scenarios.
Spica validation, required lifecycle states, and generated projections are
scored deterministically.

## Run

Install the checkout's command globally once (from the Spica repository root):

```powershell
pnpm --filter @simway/spica-eval... build
Push-Location packages/eval
npm link
Pop-Location
```

Then change to the project you want to evaluate and run:

```powershell
spica-eval eval
```

For contributors running the package from the Spica monorepo root (this
evaluates Spica's own repository):

```powershell
pnpm --filter @simway/spica-eval eval
```

This workspace command runs the package script in `packages/eval`; its reports
and run artifacts are stored under the selected project root's `.spica-eval`.
Timestamped reports are retained in `.spica-eval/history/` rather than
overwritten by later runs. You do not need it when running the globally linked
CLI from another project.

## Install a local package in WSL

From the Windows checkout, build and pack the standalone eval package:

```powershell
pnpm --filter @simway/spica-eval build
Push-Location packages/eval
pnpm pack
Pop-Location
```

In WSL, install the resulting tarball (adjust the `/mnt/...` path if your
checkout is elsewhere):

```bash
npm install --prefix "$HOME/.local" --global --omit=optional /mnt/f/workspace/spica/packages/eval/simway-spica-eval-0.0.0.tgz
cd /path/to/project
"$HOME/.local/bin/spica-eval" skill --agent claude
```

The package requires Node.js 20 or newer. The tarball contains the CLI and
Promptfoo configs; npm installs its runtime dependencies. `--omit=optional`
skips unrelated optional Promptfoo providers and browser downloads. The WSL
environment also needs the selected agent CLI and its Spica skill installed.
Use the installed CLI path above rather than a workspace-linked command. If
the error references `node_modules/.pnpm` under a Windows-mounted checkout,
check `type -a spica-eval` and run `"$HOME/.local/bin/spica-eval"` explicitly;
the workspace's native dependencies were installed for Windows, not WSL.

Agents run with the selected project as their working directory and may change
project files. The benchmark writes ADM files under `.spica/` and projections
at their normal project paths; reports and transcripts are saved under
`.spica-eval/`. Run it against a disposable checkout or a clean branch if you
need to review or discard agent changes safely.

By default this runs every benchmark scenario with all four agents. That can
make many paid LLM calls. Start with one scenario using
`SPICA_EVAL_SCENARIO=scenario-1.1-openapi-billing-detailed` to limit the run.
In PowerShell:

```powershell
$env:SPICA_EVAL_SCENARIO = "scenario-1.1-openapi-billing-detailed"
spica-eval eval
```

To run one agent, pass Promptfoo's provider filter:

```powershell
spica-eval eval --filter-providers claude
```

For GitHub Copilot only:

```powershell
spica-eval eval --filter-providers github-copilot
```

Promptfoo CLI options can be passed through the command. Promptfoo telemetry
and update checks are disabled by default. The global link points to this
checkout, so rebuild it with `pnpm --filter @simway/spica-eval... build` after
changing eval sources.

Run the skill-trigger check with the agent you want to test:

```powershell
spica-eval skill --agent claude
spica-eval skill --agent codex
spica-eval skill --agent cursor
spica-eval skill --agent copilot
```

The CLI prints the package build datetime in UTC before running. Rebuild the
package to refresh this timestamp before packing or installing an updated copy.

Override the prompt without editing the Promptfoo config:

```powershell
spica-eval skill --agent claude --input "Inspect this project's source and model its domain with Spica."
```

Or set `SPICA_EVAL_INPUT` for a multiline prompt:

```powershell
$env:SPICA_EVAL_INPUT = @'
Inspect this project's source code and model its business domain.
Use spica-architect, validate the ADM, and generate its Spica projections.
'@
spica-eval skill --agent claude
```

The default `input` prompt asks the selected agent to inspect the project's
source, invoke `spica-architect`, and create or update a canonical ADM using
Spica. Without `--input`, each run appends instructions to put the ADM under its unique
`.spica-eval/skill-runs/<agent>-<run-id>/` directory, validate it, and generate
projections there with `spica build --out`. The check confirms the skill
invocation, ADM, and C4 context projection. The same Promptfoo config is used
for every agent; the runner selects the CLI and interprets its tool-use events.
The default prompt also tells the agent not to wait for ratification. With
`--input`, the exact supplied text is passed to the agent without additions.
Each run sets `SPICA_OUTPUT_DIR` to its unique `.spica-eval/skill-runs/`
directory for Spica CLI versions that support it. The check fails if an ADM is
created or modified outside the run directory within the project. It scans
regular files, excluding `.git`, `node_modules`, and symbolic links, and compares
their state before and after the agent runs. It cannot detect files outside the
project, transient writes, or writes through excluded paths. Misplaced files are
reported but not moved or reverted. For `--input`, the check also looks for new
or modified `system-context.mmd` files in the project, excluding other files
under `.git`, `node_modules`, and `.spica-eval`. Explicit `--out`, other Spica
commands, and direct file writes can use different locations. Agents must use
an updated `spica-architect` skill to honor the directory when writing files
directly or using older Spica CLI versions. Existing project instructions
generated by `spica init` may also hard-code the old ADM location; update them
to honor `SPICA_OUTPUT_DIR` or regenerate them after reviewing local changes.
Existing installed skills must likewise be updated separately. Agents can
modify project files; use a disposable checkout if needed. Smoke prompts also
run in the selected project with their supplied text unchanged. Reports are
retained under
`.spica-eval/history/skill-<agent>-<run-id>.json`. To test a different project,
change to that project's root before running the command. From the monorepo,
for example, use `pnpm --filter @simway/spica-eval eval:skill -- --agent claude`.

The agent CLIs must be installed and authenticated. Defaults are
`claude -p --output-format stream-json --verbose
--dangerously-skip-permissions --model qwen3.8:27b`, `agent -p --output-format json`,
`codex --profile ollama --approve-for-me exec --json`, and `copilot -p` with
`--allow-all --no-ask-user --output-format json`. Override an executable with
`SPICA_EVAL_<AGENT>_BIN` or its argument vector with
`SPICA_EVAL_<AGENT>_ARGS`, where `<AGENT>` is `CLAUDE`, `CURSOR`, `CODEX`, or
`COPILOT`. Argument overrides must be JSON string arrays; `{{prompt}}` and
`{{workspace}}` are substituted as individual arguments, without a shell.
Before a skill check, the selected CLI must pass a `--version` check; failures
are reported before Promptfoo starts. This does not verify authentication.
The default Codex command requires a configured `ollama` profile. Set
`SPICA_EVAL_CODEX_ARGS` to use a different profile or command.
The default Claude model must be available from the configured provider; set
`SPICA_EVAL_CLAUDE_ARGS` to select a different model.

AX benchmark options:

- `SPICA_EVAL_SANDBOX`: base directory for per-run transcripts and metadata;
  agents still work directly in the selected project.
- `SPICA_EVAL_FAIL_UNDER`: per-scenario passing threshold (default `85`).

Shared agent option:

- `SPICA_EVAL_AGENT_TIMEOUT_MS`: agent timeout (default 30 minutes).

## Safety and CI

The evaluation providers launch the configured local executable with the
current environment and credentials, with the selected project as its working
directory. Directing Spica output to `.spica-eval/` does not sandbox agents:
they may access anything permitted to the current account. Use trusted prompts
and agent CLIs, and use a disposable container or VM for stronger isolation.
Unit tests use local fixtures and do not invoke an agent or contact an LLM.
Evaluation commands make real LLM calls; the skill-trigger checks use
non-interactive permission options appropriate to each CLI.

## Run the local-LLM smoke matrix in WSL

The smoke runner checks the canonical C4 prompt against all four coding-agent
CLIs sequentially. Each item runs the normal `spica-eval skill --input` flow:
it passes exactly `Draw a C4 system context diagram` (or the provided
`--input`) to the agent, without adding prompt text. Smoke runs write the
canonical ADM to `.spica/` inside a disposable sandbox copy of the project.
The real project's `.spica/` directory is never modified. Normal skill checks continue to use isolated
`.spica-eval/skill-runs/<agent>-<run-id>/` directories. The configured CLI
options and `SPICA_EVAL_AGENT_TIMEOUT_MS` still control headless execution.
Run it from a clean, disposable checkout because the agent CLIs receive the
project directory and may access files permitted to your user.
The runner stores scorecards at `.smoke/<run_id>.json`, refreshes
`.smoke/LATEST_SMOKE.md`, and keeps detailed logs and Promptfoo output in
the ignored `.smoke/runs/` directory. It also publishes the canonical three-lens
evidence set:

- `evidence/smoke/<run_id>.json`
- `evidence/smoke/visual_diff.md`
- `evidence/smoke/stream_replay.jsonl`
- `evals/results/LATEST_SMOKE.md`

Agent token counts are reported
when the CLI emits structured usage; otherwise the scorecard shows `n/a`.

In WSL, first check Node.js and verify that the Mac mini Ollama endpoint is
reachable:

```bash
node --version
curl --fail-with-body http://100.106.40.3:11434/api/tags
```

Install the package in WSL using the tarball built from the Windows checkout
(adjust the `/mnt/...` path for your checkout):

```powershell
pnpm --filter @simway/spica-eval... build
Push-Location packages/eval
pnpm pack
Pop-Location
```

Then, in WSL:

```bash
npm install --prefix "$HOME/.local" --global --omit=optional \
  /mnt/f/workspace/spica/packages/eval/simway-spica-eval-0.0.0.tgz
export PATH="$HOME/.local/bin:$PATH"
```

Check that each agent executable is installed and authenticated before
starting the matrix:

```bash
copilot --version
codex --version
claude --version
grok --version
```

Configure the local Ollama profiles and the Grok-backed Cursor command exactly
as follows. Copilot uses the runner's default CLI arguments.

```bash
export ANTHROPIC_AUTH_TOKEN=ollama
export ANTHROPIC_BASE_URL=http://100.106.40.3:11434
export SPICA_EVAL_CODEX_ARGS='["--profile","ollama","--approve-for-me","exec","--json","{{prompt}}"]'
export SPICA_EVAL_CLAUDE_ARGS='["-p","--output-format","stream-json","--verbose","--dangerously-skip-permissions","--model","qwen3.8:27b","{{prompt}}"]'
export SPICA_EVAL_CURSOR_BIN=grok
export SPICA_EVAL_CURSOR_ARGS='["--no-auto-update","--always-approve","-p","--output-format","streaming-json","{{prompt}}"]'
```

Start a detached run and inspect it later without waiting:

```bash
spica-eval smoke --bg
spica-eval status
cat .smoke/LATEST_SMOKE.md
```

For a blocking run, use `spica-eval smoke`. To run only selected agents, pass
a comma-separated list such as `spica-eval smoke --agents codex,claude`.
`spica-eval status --run-id <run_id>` inspects a particular run. The runner
preserves per-agent exit status, assertion status, measured ADM validation
time (with a 50 ms budget), latency, and available token counts in the JSON
scorecard. Failed agents do not stop the remaining selected agents.
The verdict contract reports deterministic failure codes:
`E_INPUT_TAMPERED` for a changed subprocess prompt,
`E_NO_SKILL_TRIGGER` for conversational output with no generated ADM, and
`E_AST_INVALID` for malformed or invariant-invalid ADM content.
Smoke scoring looks for ADM files and `system-context.mmd` files created or
modified in that item's output directory. New or modified ADMs outside the
item's output directory are reported as misplaced; existing unchanged files
do not count. The artifact scan excludes `.git`, `node_modules`, and the
smoke-run `.smoke/` directory.

The summary and scorecard record each agent's executable, exact argument array,
working directory, and relevant environment settings. Commands are passed as
separate arguments without a shell. Under `.smoke/runs/<run_id>/`, each run
writes `status.json` (the run's current scorecard), and each selected agent
gets `<agent>.promptfoo.json` (raw Promptfoo output), `<agent>.log` (command
details and output), and `<agent>.invocation.json` (invocation details alone).
Background runs also write `runner.log` with the background runner's output.
If the CLI fails its initial version check, no agent command is recorded.
Earlier runs cannot be retroactively populated.

For each agent that starts, `LATEST_SMOKE.md` and the agent log include a WSL
shell command that can be copied to rerun the agent directly. Review it first:
it runs in the original working directory and may overwrite the original
run's outputs or modify project files. Set any redacted secrets or URLs in your
shell before running it. The command inherits other environment variables from
your shell; installed CLI versions, profiles, credentials, and services must
also match the original run.

The recorded environment is limited to the selected agent's
`SPICA_EVAL_<AGENT>_BIN` and `SPICA_EVAL_<AGENT>_ARGS`,
`SPICA_EVAL_AGENT_TIMEOUT_MS`, and relevant Ollama or API endpoint settings.
Authentication tokens and API keys are recorded only as `[REDACTED]` when
present; other environment variables are not included. URLs containing
credentials or query parameters are redacted. Arguments, prompts, and logs
may still contain sensitive data: avoid putting credentials in CLI arguments
and review artifacts before sharing them.
