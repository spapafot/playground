import { spawn } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createGateway } from './gateway.mjs';

const emulatorPort = process.env.EMULATOR_PORT ?? '9297';
const endpoint = `https://127.0.0.1:${emulatorPort}`;
const sessionDirectory = path.join(os.homedir(), '.aws', 'emulator', emulatorPort);
const children = new Set();
let gateway;
let stopping = false;

async function shutdown(code) {
  if (stopping) return;
  stopping = true;
  gateway?.close();
  gateway?.closeAllConnections();
  const exits = [...children].map((child) => new Promise((resolve) => child.once('exit', resolve)));
  for (const child of children) child.kill('SIGTERM');
  await Promise.race([Promise.all(exits), delay(5000)]);
  for (const child of children) child.kill('SIGKILL');
  process.exit(code);
}

function launch(command, args, environment = process.env) {
  const child = spawn(command, args, { stdio: 'inherit', env: environment });
  children.add(child);
  child.once('error', (error) => {
    console.error(`Cannot start ${command}: ${error.message}`);
    children.delete(child);
    void shutdown(1);
  });
  child.once('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`${command} stopped unexpectedly (${signal ?? code}).`);
      void shutdown(1);
    }
  });
  return child;
}

function emulatorReady() {
  return new Promise((resolve, reject) => {
    const ca = fs.readFileSync(path.join(sessionDirectory, 'ca.pem'));
    fs.accessSync(path.join(sessionDirectory, 'emulator_credentials'));
    const request = https.get(`${endpoint}/__admin/health`, { ca, timeout: 1000 }, (response) => {
      response.resume();
      if (response.statusCode === 200) resolve(ca);
      else reject(new Error(`Emulator health: ${response.statusCode}`));
    });
    request.on('timeout', () => request.destroy(new Error('Emulator health timed out')));
    request.on('error', reject);
  });
}

process.on('SIGTERM', () => void shutdown(0));
process.on('SIGINT', () => void shutdown(0));

async function main() {
  if (fs.existsSync('/etc/playground-emulator-version')) {
    console.log(`Upstream: ${fs.readFileSync('/etc/playground-emulator-version', 'utf8').trim()}`);
  }
  launch('aws-emulator', [
    '--bind',
    '127.0.0.1',
    '--port',
    emulatorPort,
    '--telemetry',
    process.env.EMULATOR_TELEMETRY ?? 'off',
  ]);

  let ca;
  const deadline = Date.now() + 60000;
  while (!stopping && Date.now() < deadline) {
    try {
      ca = await emulatorReady();
      break;
    } catch {
      await delay(250);
    }
  }
  if (!ca) throw new Error('AWS Emulator did not become ready within 60 seconds.');
  if (stopping) return;

  launch(process.execPath, ['/opt/playground/dist/cli.js'], {
    ...process.env,
    API_HOST: '0.0.0.0',
    EMULATOR_ENDPOINT: endpoint,
    EMULATOR_DIR: path.dirname(sessionDirectory),
  });

  gateway = createGateway({ endpoint, ca });
  gateway.on('error', (error) => {
    console.error(`AWS gateway: ${error.message}`);
    void shutdown(1);
  });
  gateway.listen(Number(process.env.GATEWAY_PORT ?? 4566), '0.0.0.0', () => {
    console.log(`AWS APIs on HTTP port ${process.env.GATEWAY_PORT ?? 4566}.`);
    console.log("Use this run's emulator_credentials file; credentials rotate on restart.");
    console.log('Resources are temporary and are lost when the emulator stops.');
  });
}

main().catch((error) => {
  console.error(error.message);
  void shutdown(1);
});
