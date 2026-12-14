const fs = require('node:fs');
const path = require('node:path');
const { sync: spawnSync } = require('cross-spawn');

const input = process.argv[2];
const agent = process.env.SPICA_EVAL_SKILL_AGENT;
const DEFAULTS = {
  claude: {
    command: 'claude',
    args: [
      '-p',
      '--output-format',
      'stream-json',
      '--verbose',
      '--dangerously-skip-permissions',
      '{{prompt}}',
    ],
  },
  codex: {
    command: 'codex',
    args: ['exec', '--json', '--full-auto', '{{prompt}}'],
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
const prompt = `${input} This is a non-interactive request: do not wait for ratification.`;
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

function resolveArgs() {
  const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
  const configuredArgs = process.env[`${prefix}_ARGS`];
  if (!configuredArgs) {
    return DEFAULTS[agent].args.map((arg) =>
      arg.replaceAll('{{prompt}}', prompt).replaceAll('{{workspace}}', projectRoot),
    );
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
  return args.map((arg) =>
    arg.replaceAll('{{prompt}}', prompt).replaceAll('{{workspace}}', projectRoot),
  );
}

function getTimeout() {
  const value = process.env.SPICA_EVAL_AGENT_TIMEOUT_MS;
  if (value === undefined) return 900000;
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

const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
const command = process.env[`${prefix}_BIN`] || DEFAULTS[agent].command;
const run = spawnSync(
  command,
  resolveArgs(),
  { cwd: projectRoot, encoding: 'utf8', timeout: getTimeout(), maxBuffer: 67108864 },
);
if (run.stderr) {
  process.stderr.write(run.stderr);
}

const events = parseEvents(run.stdout || '');
const skillOutputPath = path.resolve(
  projectRoot,
  process.env.SPICA_EVAL_SKILL_OUTPUT || '.spica',
);
const generatedFiles = files(skillOutputPath);
const outputFiles = generatedFiles.filter((file) => file.endsWith('.adm.json'));
const projectionFiles = generatedFiles.filter((file) => !file.endsWith('.adm.json'));
const stderr = (run.stderr || '').trim();
const error = run.error
  ? run.error.code === 'ENOENT'
    ? `${agent} CLI executable "${command}" was not found. Install the CLI and ensure it is on PATH, or set ${prefix}_BIN to its full path.`
    : `Unable to start ${agent} CLI "${command}": ${run.error.message}`
  : run.status !== 0
    ? `${agent} CLI exited with code ${run.status}${stderr ? `: ${stderr.slice(-2000)}` : '.'}`
    : undefined;
console.log(JSON.stringify({
  exitCode: run.status,
  error,
  agent,
  projectRoot,
  tools: [...new Set(events.flatMap(eventTools))],
  skills: [...new Set(events.flatMap(eventSkills))],
  files: outputFiles,
  projections: projectionFiles,
  contents: Object.fromEntries(
    outputFiles.map((file) => [file, fs.readFileSync(path.join(projectRoot, file), 'utf8')]),
  ),
}));
