// Runs the browser smoke scripts one after another and prints a pass/fail summary. Needs the
// API, the web dev server and the emulator running, like each script. Each script's output goes
// to its own log file, and the summary shows the end of the log of every script that failed.
// Usage: node scripts/smoke/run-all.mjs [--shard=<n>/<total>] [name filter ...]
//   A filter keeps the scripts whose file name starts with it: `ec2` runs every ec2-* script.
//   A shard runs one part of the selected scripts; scripts/test/lanes.mjs runs the parts side by
//   side, each against its own emulator.
// Env: as the scripts (PLAYGROUND_WEB_URL, PLAYGROUND_API_URL, PLAYGROUND_SMOKE_SHELL).
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SMOKE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SELF = path.basename(fileURLToPath(import.meta.url));
// The longest scripts (EC2 launch, RDS create) take a few minutes; this only stops a hung browser
const SCRIPT_TIMEOUT_MS = 15 * 60 * 1000;
const FAILURE_TAIL_LINES = 15;
const MS_PER_SECOND = 1000;

function selectScripts(filters) {
  const scripts = readdirSync(SMOKE_DIR)
    .filter((file) => file.endsWith('.mjs') && file !== SELF)
    .sort();
  if (filters.length === 0) return scripts;
  return scripts.filter((file) => filters.some((filter) => file.startsWith(filter)));
}

/** Every <total>th script from the <n>th on, so a service's long scripts spread over the shards. */
function takeShard(scripts, shard) {
  if (shard === undefined) return scripts;
  const [number, total] = shard.split('/').map(Number);
  if (!(number >= 1 && number <= total)) {
    console.error('--shard must look like 1/3.');
    process.exit(1);
  }
  return scripts.filter((_, index) => index % total === number - 1);
}

function runScript(file, logPath) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const output = createWriteStream(logPath);
    const child = spawn(process.execPath, [path.join(SMOKE_DIR, file)], {
      env: process.env,
      timeout: SCRIPT_TIMEOUT_MS,
    });
    child.stdout.pipe(output, { end: false });
    child.stderr.pipe(output, { end: false });
    child.on('close', (code, signal) => {
      output.end();
      resolve({ file, code, signal, seconds: (Date.now() - startedAt) / MS_PER_SECOND });
    });
  });
}

function tailOf(logPath) {
  const lines = readFileSync(logPath, 'utf8').trimEnd().split(/\r?\n/);
  return lines.slice(-FAILURE_TAIL_LINES).join('\n');
}

const SHARD_OPTION = '--shard=';
const cliArguments = process.argv.slice(2);
const shard = cliArguments.find((argument) => argument.startsWith(SHARD_OPTION));
const filters = cliArguments.filter((argument) => argument !== shard);
const scripts = takeShard(selectScripts(filters), shard?.slice(SHARD_OPTION.length));
if (scripts.length === 0) {
  console.error('No smoke script matches the filter.');
  process.exit(1);
}

const logDir = path.join(os.tmpdir(), `playground-smoke-${Date.now()}-${process.pid}`);
mkdirSync(logDir, { recursive: true });
console.log(`Running ${scripts.length} smoke scripts; logs in ${logDir}`);

const results = [];
for (const file of scripts) {
  const logPath = path.join(logDir, file.replace(/\.mjs$/, '.log'));
  const result = await runScript(file, logPath);
  const passed = result.code === 0;
  const reason = result.signal ? ` (stopped: ${result.signal})` : '';
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${file}  ${result.seconds.toFixed(0)} s${reason}`);
  results.push({ ...result, passed, logPath });
}

const failures = results.filter((result) => !result.passed);
for (const failure of failures) {
  console.log(`\n--- ${failure.file} (${failure.logPath})\n${tailOf(failure.logPath)}`);
}
console.log(`\n${results.length - failures.length} of ${results.length} smoke scripts passed.`);
process.exit(failures.length === 0 ? 0 : 1);
