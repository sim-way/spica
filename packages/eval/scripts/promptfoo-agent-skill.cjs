const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { sync: spawnSync } = require('cross-spawn');

const pureInput = process.env.SPICA_EVAL_PURE_INPUT === '1';
const FAILURE_CODES = {
  INPUT_TAMPERED: 'E_INPUT_TAMPERED',
  NO_SKILL_TRIGGER: 'E_NO_SKILL_TRIGGER',
};
const input = pureInput ? process.env.SPICA_EVAL_INPUT : process.argv[2];
const agent = process.env.SPICA_EVAL_SKILL_AGENT;
const smokeRun = Boolean(process.env.SPICA_EVAL_SMOKE_INVOCATION);
const DEFAULTS = {
  claude: {
    command: 'claude',
    args: [
      '-p',
      '--output-format',
      'stream-json',
      '--verbose',
      '--dangerously-skip-permissions',
      '--model',
      'qwen3.8:27b',
      '{{prompt}}',
    ],
  },
  codex: {
    command: 'codex',
    args: ['--profile', 'ollama', '--approve-for-me', 'exec', '--json', '{{prompt}}'],
  },
  cursor: {
    command: 'agent',
    args: ['-p', '--output-format', 'json', '{{prompt}}'],
  },
  copilot: {
    command: 'copilot',
    args: [
      '-p',
      '{{prompt}}',
      '--allow-all',
      '--no-ask-user',
      '--output-format',
      'json',
    ],
  },
};

if (!input) {
  throw new Error('Promptfoo did not provide a prompt');
}
const prompt = pureInput
  ? input
  : `${input} This is a non-interactive request: do not wait for ratification.`;
if (!Object.hasOwn(DEFAULTS, agent)) {
  throw new Error(
    `SPICA_EVAL_SKILL_AGENT must be one of: ${Object.keys(DEFAULTS).join(', ')}.`,
  );
}

const projectRoot = path.resolve(
  process.env.SPICA_EVAL_PROJECT_ROOT || process.env.INIT_CWD || process.cwd(),
);

function files(directory, base = projectRoot) {
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return files(file, base);
    return entry.isFile() ? [path.relative(base, file)] : [];
  });
}

function projectArtifacts(directory = projectRoot, includeEval = false, excludeSmoke = false) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (
        ['.git', 'node_modules'].includes(entry.name) ||
        (!includeEval && entry.name === '.spica-eval') ||
        (excludeSmoke && file === path.join(projectRoot, '.smoke'))
      ) return [];
      return projectArtifacts(file, includeEval, excludeSmoke);
    }
    return entry.isFile() && (entry.name.endsWith('.adm.json') || entry.name === 'system-context.mmd')
      ? [path.relative(projectRoot, file)]
      : [];
  });
}

function artifactState(file) {
  const absolute = path.join(projectRoot, file);
  const stat = fs.statSync(absolute);
  const hash = createHash('sha256').update(fs.readFileSync(absolute)).digest('hex');
  return `${stat.mtimeMs}:${stat.ctimeMs}:${hash}`;
}

function pureArtifacts() {
  const output = process.env.SPICA_EVAL_SKILL_OUTPUT;
  return [...new Set([
    ...projectArtifacts(projectRoot, false, smokeRun),
    ...(output ? files(path.resolve(projectRoot, output)).filter((file) =>
      file.endsWith('.adm.json') || path.basename(file) === 'system-context.mmd',
    ) : []),
  ])];
}

function resolveArgs() {
  const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
  const configuredArgs = process.env[`${prefix}_ARGS`];
  const substitute = (arg) => arg.replaceAll(
    /\{\{prompt\}\}|\{\{workspace\}\}/g,
    (placeholder) => placeholder === '{{prompt}}' ? prompt : projectRoot,
  );
  if (!configuredArgs) {
    return DEFAULTS[agent].args.map(substitute);
  }

  let args;
  try {
    args = JSON.parse(configuredArgs);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${prefix}_ARGS must be a JSON string array: ${detail}`);
  }
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
    throw new Error(`${prefix}_ARGS must be a JSON string array.`);
  }
  return args.map(substitute);
}

function getTimeout() {
  const value = process.env.SPICA_EVAL_AGENT_TIMEOUT_MS;
  if (value === undefined) return 30 * 60 * 1000;
  const timeoutMs = Number(value);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error('SPICA_EVAL_AGENT_TIMEOUT_MS must be a positive integer.');
  }
  return timeoutMs;
}

function skillFromTool(name, input) {
  if (typeof input === 'string') {
    try {
      input = JSON.parse(input);
    } catch {
      return undefined;
    }
  }
  if (
    typeof name !== 'string' ||
    !/^(?:skill|skillinvocation)$/i.test(name) ||
    input === null ||
    typeof input !== 'object'
  ) {
    return undefined;
  }
  const skill = input.skill ?? input.skillName ?? input.name;
  return typeof skill === 'string' ? skill : undefined;
}

function eventSkills(event) {
  const skills = [];
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== 'object') return;

    const functionCall = value.function;
    const skill = skillFromTool(
      value.toolName ?? value.tool_name ?? value.name ?? functionCall?.name,
      value.arguments ?? value.input ?? value.args ?? functionCall?.arguments,
    );
    if (skill) skills.push(skill);

    const type = typeof value.type === 'string' ? value.type.toLowerCase() : '';
    if (type === 'skill' || type.includes('skill.')) {
      const eventSkill = value.skill ?? value.skillName ?? value.name;
      if (typeof eventSkill === 'string') skills.push(eventSkill);
    }

    // Codex exposes skill reads as command executions instead of Skill tool calls.
    const evidence = [value.command, value.file_path, value.path, value.url]
      .filter((field) => typeof field === 'string');
    if (
      /command_execution|exec_command|tool_use|tool_call|function_call/i.test(type) &&
      evidence.some((field) => /spica-architect[\\/]+SKILL\.md/i.test(field))
    ) {
      skills.push('spica-architect');
    }

    Object.values(value).forEach(visit);
  };
  visit(event);
  return skills;
}

function eventTools(event) {
  const tools = [];
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== 'object') return;

    const type = typeof value.type === 'string' ? value.type.toLowerCase() : '';
    if (typeof value.toolName === 'string') tools.push(value.toolName);
    if (typeof value.tool_name === 'string') tools.push(value.tool_name);
    if (type === 'tool_use' || type === 'tool_call' || type === 'function_call') {
      const name = value.name ?? value.function?.name;
      if (typeof name === 'string') tools.push(name);
    }
    if (type === 'command_execution' || type === 'exec_command') {
      tools.push('command_execution');
    }
    Object.values(value).forEach(visit);
  };
  visit(event);
  return tools;
}

function parseEvents(stdout) {
  const output = stdout.trim();
  if (!output) return [];
  try {
    const parsed = JSON.parse(output);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
      return Array.isArray(parsed.events) ? parsed.events : [parsed];
    }
  } catch {
    // Agent CLIs that stream events emit one JSON object per line.
  }
  return output
    .split(/\r?\n/)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter((event) => event !== null && typeof event === 'object');
}

function readTokenUsage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const inputTokens = value.input_tokens ?? value.prompt_tokens ?? value.inputTokens ?? value.promptTokens;
  const outputTokens = value.output_tokens ?? value.completion_tokens ?? value.outputTokens ?? value.completionTokens;
  const totalTokens = value.total_tokens ?? value.totalTokens;
  const numbers = [inputTokens, outputTokens, totalTokens];
  if (!numbers.some((number) => Number.isSafeInteger(number) && number >= 0)) return undefined;
  return {
    inputTokens: Number.isSafeInteger(inputTokens) && inputTokens >= 0 ? inputTokens : null,
    outputTokens: Number.isSafeInteger(outputTokens) && outputTokens >= 0 ? outputTokens : null,
    totalTokens: Number.isSafeInteger(totalTokens) && totalTokens >= 0
      ? totalTokens
      : Number.isSafeInteger(inputTokens) && inputTokens >= 0 &&
          Number.isSafeInteger(outputTokens) && outputTokens >= 0
        ? inputTokens + outputTokens
        : null,
  };
}

function eventTokenUsage(events) {
  let latest;
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== 'object') return;
    for (const key of ['usage', 'tokenUsage', 'token_usage']) {
      const usage = readTokenUsage(value[key]);
      if (usage) latest = usage;
    }
    Object.values(value).forEach(visit);
  };
  events.forEach(visit);
  return latest ?? null;
}

const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
const command = process.env[`${prefix}_BIN`] || DEFAULTS[agent].command;
const args = resolveArgs();
const promptArgs = pureInput ? args.filter((arg) => arg.includes(prompt)) : [];
const inputTamper = pureInput &&
  (promptArgs.length !== 1 || promptArgs[0] !== prompt);
const skillOutputPath = path.resolve(
  projectRoot,
  process.env.SPICA_EVAL_SKILL_OUTPUT || '.spica',
);
const projectAdms = () => projectArtifacts(projectRoot, true, smokeRun)
  .filter((file) => file.endsWith('.adm.json'));
const previousAdms = new Map(projectAdms().map((file) => [file, artifactState(file)]));
const previousArtifacts = pureInput
  ? new Map(pureArtifacts().map((file) => [file, artifactState(file)]))
  : undefined;
if (process.env.SPICA_EVAL_SMOKE_INVOCATION) {
  const environment = Object.fromEntries(
    ['SPICA_EVAL_PROJECT_ROOT', 'SPICA_EVAL_SKILL_AGENT', 'SPICA_EVAL_SKILL_OUTPUT', 'SPICA_EVAL_PURE_INPUT', 'SPICA_EVAL_INPUT']
      .filter((key) => process.env[key] !== undefined)
      .map((key) => [key, process.env[key]]),
  );
  fs.writeFileSync(
    process.env.SPICA_EVAL_SMOKE_INVOCATION,
    `${JSON.stringify({ command, args, cwd: projectRoot, environment }, null, 2)}\n`,
    'utf8',
  );
}
const run = spawnSync(
  command,
  args,
  { cwd: projectRoot, encoding: 'utf8', timeout: getTimeout(), maxBuffer: 67108864 },
);
if (run.stderr) {
  process.stderr.write(run.stderr);
}

const events = parseEvents(run.stdout || '');
const misplacedAdms = projectAdms().filter((file) => {
  const relative = path.relative(skillOutputPath, path.join(projectRoot, file));
  const outsideOutput = relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  return outsideOutput && previousAdms.get(file) !== artifactState(file);
});
const generatedFiles = pureInput
  ? pureArtifacts().filter((file) => previousArtifacts.get(file) !== artifactState(file))
  : files(skillOutputPath);
const outputFiles = generatedFiles.filter((file) => file.endsWith('.adm.json'));
const projectionFiles = generatedFiles.filter((file) => !file.endsWith('.adm.json'));
const stderr = (run.stderr || '').trim();
const agentError = run.error
  ? run.error.code === 'ENOENT'
    ? `${agent} CLI executable "${command}" was not found. Install the CLI and ensure it is on PATH, or set ${prefix}_BIN to its full path.`
    : `Unable to start ${agent} CLI "${command}": ${run.error.message}`
  : run.status !== 0
    ? `${agent} CLI exited with code ${run.status}${stderr ? `: ${stderr.slice(-2000)}` : '.'}`
    : undefined;
const error = [
  agentError,
  misplacedAdms.length
    ? `ADM files created or modified outside the skill run directory: ${misplacedAdms.join(', ')}. These files were not moved or reverted.`
    : undefined,
].filter(Boolean).join('\n') || undefined;
console.log(JSON.stringify({
  exitCode: run.status,
  error,
  failureCode: inputTamper
    ? FAILURE_CODES.INPUT_TAMPERED
    : outputFiles.length === 0
      ? FAILURE_CODES.NO_SKILL_TRIGGER
      : null,
  agent,
  projectRoot,
  pureInput,
  inputTamper,
  capturedPromptArgs: pureInput ? args.filter((arg) => arg === prompt) : [],
  skillOutput: process.env.SPICA_EVAL_SKILL_OUTPUT || null,
  tools: [...new Set(events.flatMap(eventTools))],
  skills: [...new Set(events.flatMap(eventSkills))],
  tokenUsage: eventTokenUsage(events),
  files: outputFiles,
  projections: projectionFiles,
  contents: Object.fromEntries(
    outputFiles.map((file) => [file, fs.readFileSync(path.join(projectRoot, file), 'utf8')]),
  ),
}));
