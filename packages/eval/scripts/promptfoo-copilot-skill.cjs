const fs = require('node:fs');
const path = require('node:path');
const { sync: spawnSync } = require('cross-spawn');

const prompt = process.argv[2];
if (!prompt) {
  throw new Error('Promptfoo did not provide a prompt');
}

const projectRoot = path.resolve(
  process.env.SPICA_EVAL_PROJECT_ROOT || process.env.INIT_CWD || process.cwd(),
);

function files(directory, base = projectRoot) {
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return files(file, base);
    return entry.isFile() && file.endsWith('.adm.json') ? [path.relative(base, file)] : [];
  });
}

const run = spawnSync(
  process.env.SPICA_EVAL_COPILOT_BIN || 'copilot',
  ['-p', prompt, '--allow-all', '--no-ask-user', '--output-format', 'json'],
  { cwd: projectRoot, encoding: 'utf8', timeout: 900000, maxBuffer: 67108864 },
);
if (run.error) {
  throw run.error;
}
if (run.stderr) {
  process.stderr.write(run.stderr);
}

const events = (run.stdout || '')
  .split(/\r?\n/)
  .map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  })
  .filter(Boolean);
const outputFiles = [
  ...files(path.join(projectRoot, '.spica')),
  ...[
    path.join('docs', 'diagrams', 'system-context.mmd'),
  ].filter((file) => fs.existsSync(path.join(projectRoot, file))),
];
console.log(JSON.stringify({
  exitCode: run.status,
  projectRoot,
  tools: events
    .filter((event) => event.type === 'tool.execution_start')
    .map((event) => event.data?.toolName),
  skills: events
    .filter((event) => event.type === 'tool.execution_start' && event.data?.toolName === 'skill')
    .map((event) => event.data.arguments?.skill),
  files: outputFiles,
  contents: Object.fromEntries(
    outputFiles.map((file) => [file, fs.readFileSync(path.join(projectRoot, file), 'utf8')]),
  ),
}));
if (run.status !== 0) {
  process.exitCode = run.status || 1;
}
