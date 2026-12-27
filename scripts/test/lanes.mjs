// Runs the slow suites in parallel lanes. Each lane starts its own throwaway emulator (and, for
// the smoke scripts, its own built console), so lanes never see each other's resources and the
// emulator started with `npm run emulator` is not touched.
// Usage: node scripts/test/lanes.mjs <live|smoke|all> [--lanes=<n>] [name filter ...]
//   Filters go to vitest (part of a test file's path) or to the smoke runner (a file name prefix).
// Needs the playground/aws-emulator image, and `npm run build` first for the smoke scripts.
import { spawn } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const API_DIR = path.join(ROOT, 'apps/api');
const IMAGE = 'playground/aws-emulator';
const DEFAULT_LANES = 3;
// Lane 1 uses 9397 and 9400-9496, lane 2 uses 9497 and 9500-9596, and so on. The emulator started
// with `npm run emulator` uses 9297 and 9300-9396.
const BASE_EMULATOR_PORT = 9297;
const PORTS_PER_LANE = 100;
const FIRST_LISTENER_OFFSET = 3;
// As many as fit before the next lane's emulator port
const LISTENER_PORTS = PORTS_PER_LANE - FIRST_LISTENER_OFFSET;
const BASE_CONSOLE_PORT = 8790;
const START_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 250;
const SUMMARY_LINES = 60;

function createLane(number, workDir) {
  const emulatorPort = BASE_EMULATOR_PORT + number * PORTS_PER_LANE;
  const firstListener = emulatorPort + FIRST_LISTENER_OFFSET;
  const consoleUrl = `http://127.0.0.1:${BASE_CONSOLE_PORT + number}`;
  const emulatorDir = path.join(workDir, `lane-${number}`);
  mkdirSync(emulatorDir, { recursive: true });
  return {
    number,
    container: `playground-lane-${number}`,
    emulatorPort,
    listenerRange: `${firstListener}-${firstListener + LISTENER_PORTS - 1}`,
    consolePort: BASE_CONSOLE_PORT + number,
    consoleUrl,
    emulatorDir,
    sessionDir: path.join(emulatorDir, String(emulatorPort)),
    log: path.join(workDir, `lane-${number}.log`),
    children: [],
  };
}

function laneEnvironment(lane) {
  return {
    ...process.env,
    EMULATOR_ENDPOINT: `https://127.0.0.1:${lane.emulatorPort}`,
    EMULATOR_DIR: lane.emulatorDir,
    EMULATOR_LISTENER_PORT_RANGE: lane.listenerRange,
    PLAYGROUND_REQUIRE_EMULATOR: '1',
    PLAYGROUND_WEB_URL: lane.consoleUrl,
    PLAYGROUND_API_URL: `${lane.consoleUrl}/api`,
  };
}

function run(command, args, { cwd = ROOT, env = process.env, log, lane } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env });
    lane?.children.push(child);
    let output = '';
    const collect = (chunk) => {
      output += chunk;
      log?.write(chunk);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

async function waitUntil(description, check) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

function isEmulatorHealthy(lane) {
  const caFile = path.join(lane.sessionDir, 'ca.pem');
  if (!existsSync(caFile)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const url = `https://127.0.0.1:${lane.emulatorPort}/__admin/health`;
    https
      .get(url, { ca: readFileSync(caFile), agent: false }, (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      })
      .on('error', () => resolve(false));
  });
}

async function startEmulator(lane) {
  const { code, output } = await run('docker', [
    ...['run', '--rm', '--detach', '--name', lane.container, '--memory', '2g'],
    ...['--env', 'EMULATOR_TELEMETRY=off'],
    ...['--env', `EMULATOR_LISTENER_PORT_RANGE=${lane.listenerRange}`],
    ...['--publish', `127.0.0.1:${lane.emulatorPort}:${lane.emulatorPort}`],
    ...['--publish', `127.0.0.1:${lane.listenerRange}:${lane.listenerRange}`],
    ...['--volume', `${lane.emulatorDir}:/home/emulator/.aws/emulator`],
    ...[IMAGE, '-p', String(lane.emulatorPort)],
  ]);
  if (code !== 0) throw new Error(`Lane ${lane.number}: ${output.trim()}`);
  lane.isStarted = true;
  await waitUntil(`the emulator of lane ${lane.number}`, () => isEmulatorHealthy(lane));
}

async function startConsole(lane, log) {
  const args = ['apps/api/dist/cli.js', '--web-dir', 'apps/web/dist', '--port', lane.consolePort];
  void run(process.execPath, args.map(String), { env: laneEnvironment(lane), log, lane });
  await waitUntil(`the console of lane ${lane.number}`, () =>
    fetch(`${lane.consoleUrl}/api/services`).then(
      (response) => response.ok,
      () => false,
    ),
  );
}

async function runLane(lane, laneCount, suites, filters) {
  const log = createWriteStream(lane.log);
  const env = laneEnvironment(lane);
  const shard = `--shard=${lane.number}/${laneCount}`;
  await startEmulator(lane);
  const results = [];
  if (suites.includes('live')) {
    const vitest = path.join(ROOT, 'node_modules/vitest/vitest.mjs');
    const args = [vitest, 'run', '--config', 'vitest.live.config.ts', '--passWithNoTests', shard];
    const result = await run(process.execPath, [...args, ...filters], { cwd: API_DIR, env, log });
    results.push({ suite: 'live', ...result });
  }
  if (suites.includes('smoke')) {
    await startConsole(lane, log);
    const args = ['scripts/smoke/run-all.mjs', shard, ...filters];
    results.push({ suite: 'smoke', ...(await run(process.execPath, args, { env, log })) });
  }
  log.end();
  return results;
}

async function stopLane(lane) {
  for (const child of lane.children) child.kill();
  if (lane.isStarted) await run('docker', ['stop', '--time', '2', lane.container]);
}

const [suite, ...options] = process.argv.slice(2);
if (!['live', 'smoke', 'all'].includes(suite)) {
  console.error('Usage: node scripts/test/lanes.mjs <live|smoke|all> [--lanes=<n>] [filter ...]');
  process.exit(1);
}
const LANES_OPTION = '--lanes=';
const lanesOption = options.find((option) => option.startsWith(LANES_OPTION));
const laneCount = Number(lanesOption?.slice(LANES_OPTION.length) ?? DEFAULT_LANES);
const filters = options.filter((option) => option !== lanesOption);
const suites = suite === 'all' ? ['live', 'smoke'] : [suite];

const workDir = mkdtempSync(path.join(os.tmpdir(), 'playground-lanes-'));
const lanes = Array.from({ length: laneCount }, (_, index) => createLane(index + 1, workDir));
console.log(`Running ${suites.join(' and ')} in ${laneCount} lanes; logs in ${workDir}`);

const startedAt = Date.now();
let hasFailed = false;
try {
  const outcomes = await Promise.allSettled(
    lanes.map((lane) => runLane(lane, laneCount, suites, filters)),
  );
  outcomes.forEach((outcome, index) => {
    const lane = lanes[index];
    if (outcome.status === 'rejected') {
      hasFailed = true;
      console.log(`\n=== lane ${lane.number}: ${outcome.reason.message}`);
      return;
    }
    for (const { suite: name, code, output } of outcome.value) {
      const isPassed = code === 0;
      hasFailed ||= !isPassed;
      // A passed lane only needs its totals; a failed one shows the end of its output
      const tail = output
        .trimEnd()
        .split(/\r?\n/)
        .slice(isPassed ? -6 : -SUMMARY_LINES);
      console.log(`\n=== lane ${lane.number} ${name}: ${isPassed ? 'PASS' : 'FAIL'}`);
      console.log(tail.join('\n'));
    }
  });
} finally {
  await Promise.all(lanes.map(stopLane));
  // The logs stay for reading; the credentials of the stopped emulators go
  for (const lane of lanes) rmSync(lane.emulatorDir, { recursive: true, force: true });
}
console.log(`\nDone in ${Math.round((Date.now() - startedAt) / 1000)} s.`);
process.exit(hasFailed ? 1 : 0);
