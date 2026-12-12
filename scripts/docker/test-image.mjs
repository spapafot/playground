import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const image = process.env.PLAYGROUND_IMAGE ?? 'playground/local:dev';
const name = `playground-test-${Date.now()}`;
const volume = `${name}-session`;
const network = `${name}-network`;
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-docker-'));

function docker(args, options = {}) {
  return execFileSync('docker', args, { encoding: 'utf8', ...options })?.trim() ?? '';
}

async function healthy() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const state = JSON.parse(docker(['inspect', name]))[0].State;
    if (!state.Running) throw new Error(`Container exited: ${state.ExitCode}`);
    if (state.Health?.Status === 'healthy') return;
    await delay(1000);
  }
  throw new Error('Container did not become healthy.');
}

function sdkCheck(endpoint, empty = false) {
  docker(
    [
      'run',
      '--rm',
      '--network',
      network,
      '--entrypoint',
      'node',
      '-v',
      `${volume}:/home/emulator/.aws/emulator:ro`,
      '-e',
      `AWS_ENDPOINT_URL=${endpoint}`,
      '-e',
      `EXPECT_EMPTY=${empty ? '1' : '0'}`,
      image,
      '/opt/playground/container/sdk-check.mjs',
    ],
    { stdio: 'inherit' },
  );
}

try {
  docker(['image', 'inspect', image]);
  docker(['network', 'create', network]);
  docker(['volume', 'create', volume]);
  docker([
    'run',
    '-d',
    '--name',
    name,
    '--network',
    network,
    '--network-alias',
    'playground',
    '--memory=2g',
    '--memory-swap=2g',
    '-p',
    '127.0.0.1::4566',
    '-p',
    '127.0.0.1::8787',
    '-v',
    `${volume}:/home/emulator/.aws/emulator`,
    image,
  ]);
  await healthy();
  const ports = JSON.parse(docker(['inspect', name]))[0].NetworkSettings.Ports;
  const consolePort = ports['8787/tcp'][0].HostPort;
  const awsPort = ports['4566/tcp'][0].HostPort;
  const response = await fetch(`http://127.0.0.1:${consolePort}/s3/buckets`, {
    headers: { Accept: 'text/html' },
  });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<html/);
  const status = await fetch(`http://127.0.0.1:${consolePort}/api/health`);
  assert.equal((await status.json()).status, 'connected');
  const rejected = await fetch(`http://127.0.0.1:${consolePort}/api/services`, {
    headers: { Origin: 'https://unrelated.example' },
  });
  assert.equal(rejected.status, 403, 'Console origin guard is retained');
  console.log('PASS console: built UI, emulator connection and origin guard.');

  // Same-network service DNS, then a real host client against the published port.
  sdkCheck('http://playground:4566', true);
  const credentialsFile = path.join(temporaryDirectory, 'credentials');
  docker(['cp', `${name}:/home/emulator/.aws/emulator/9297/emulator_credentials`, credentialsFile]);
  execFileSync(process.execPath, [fileURLToPath(new URL('./sdk-check.mjs', import.meta.url))], {
    stdio: 'inherit',
    env: {
      ...process.env,
      EXPECT_EMPTY: '0',
      AWS_ENDPOINT_URL: `http://127.0.0.1:${awsPort}`,
      PLAYGROUND_CREDENTIALS_FILE: credentialsFile,
    },
  });
  docker(['stop', '--time', '10', name]);
  assert.equal(docker(['inspect', '-f', '{{.State.ExitCode}}', name]), '0');
  docker(['start', name]);
  await healthy();
  sdkCheck('http://playground:4566', true);
  console.log('PASS restart: connection files rotate and resources are cleared.');

  // A dead engine must stop the image rather than leave a deceptively working console.
  docker([
    'exec',
    name,
    'node',
    '--input-type=module',
    '-e',
    `
    import fs from 'node:fs';
    for (const pid of fs.readdirSync('/proc').filter((name) => /^\\d+$/.test(name))) {
      try {
        if (fs.readFileSync('/proc/' + pid + '/comm', 'utf8').trim() === 'aws-emulator') {
          process.kill(Number(pid), 'SIGKILL');
        }
      } catch { /* process may already have exited */ }
    }
  `,
  ]);
  assert.equal(docker(['wait', name]), '1');
  console.log('PASS supervision: engine failure terminates the container.');
} catch (error) {
  try {
    console.error(docker(['logs', '--tail', '30', name]));
  } catch {
    /* never created */
  }
  throw error;
} finally {
  for (const args of [
    ['rm', '-f', name],
    ['volume', 'rm', volume],
    ['network', 'rm', network],
  ]) {
    try {
      docker(args, { stdio: 'pipe' });
    } catch {
      /* clean up only test-owned resources */
    }
  }
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}
