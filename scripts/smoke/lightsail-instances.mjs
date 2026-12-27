// Browser smoke test for the Lightsail instances area. Needs the API, the web dev server and the
// emulator. It creates an instance in the form, opens every tab of the instance page, attaches
// and detaches a static IP, adds a firewall rule, changes the networking type and back, stops,
// starts and deletes the instance, and creates and deletes a key pair on the SSH keys page.
// Everything it makes is deleted again through the API, also when a step fails.
// Usage: node scripts/smoke/lightsail-instances.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lightsail-instances');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const instanceName = `lc-ls-inst-smoke-${suffix}`;
const staticIpName = `lc-ls-inst-ip-${suffix}`;
const keyPairName = `lc-ls-inst-key-${suffix}`;
const zoneName = `lc-ls-inst-${suffix}.dev`;
const instancePath = `/lightsail/instances/${encodeURIComponent(instanceName)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lightsail-instances smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const url = response.url();
    if (url.includes('/api/') && response.status() >= 400) {
      recordProblem(`API ${response.request().method()} ${url} -> ${response.status()}`);
    }
  });
}

async function openPage(page, url, readyLocator) {
  const transientErrorsBefore = transientErrorCount;
  await page.goto(url);
  try {
    await readyLocator.waitFor();
  } catch (error) {
    if (transientErrorCount === transientErrorsBefore) throw error;
    log(`Dev server re-bundled its dependencies; reloading ${url}`);
    await page.goto(url);
    await readyLocator.waitFor();
  }
}

async function warmUp(page) {
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of [
      '/lightsail/instances',
      '/lightsail/instances/create',
      '/lightsail/instances/ssh-keys',
      `${instancePath}?tab=networking`,
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}

async function openTab(page, label, readyLocator) {
  await page.getByRole('tab', { name: label }).click();
  await readyLocator.waitFor();
}

async function createInstanceInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/instances/create`,
    page.getByRole('heading', { level: 1, name: 'Create an instance' }),
  );
  await page.getByText('You are creating this instance in Virginia, Zone A (us-east-1a)').waitFor();
  await page.getByRole('radio', { name: 'Linux operating system' }).click();
  await page.getByRole('radio', { name: 'Ubuntu 24 04' }).click();
  await page.getByRole('radio', { name: /^IPv6-only/ }).click();
  await page.getByRole('radio', { name: /\$3\.50\s*USD per month/, checked: true }).waitFor();
  await page.getByRole('radio', { name: /^Dual-stack/ }).click();
  await page.getByRole('radio', { name: /\$5\s*USD per month/ }).click();
  await page.getByRole('textbox', { name: 'Instance name' }).fill(instanceName);
  await page.getByRole('checkbox', { name: 'Enable Automatic Snapshots' }).check();
  await page.getByRole('button', { name: /Snapshot time/ }).click();
  await page.getByRole('option', { name: '22:00 UTC' }).click();
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByRole('textbox', { name: 'Key' }).fill('team');
  await page.getByRole('textbox', { name: 'Value' }).fill('smoke');
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create instance' }).click();
  await expectFlash(page, `Created the instance ${instanceName}.`);
  await page.getByRole('link', { name: instanceName }).waitFor();
  await screenshot(page, 'instances-cards');
  log('Created the instance in the form');
}

async function checkTabs(page) {
  await openPage(
    page,
    `${BASE_URL}${instancePath}`,
    page.getByRole('heading', { level: 1, name: instanceName }),
  );
  await page.getByText('Running', { exact: true }).first().waitFor();
  await page.getByRole('heading', { name: 'Connect using your own SSH client' }).waitFor();
  await page.getByText(/^ssh -i LightsailDefaultKey-us-east-1\.pem ubuntu@/).waitFor();
  await screenshot(page, 'connect-tab');

  await openTab(page, 'Storage', page.getByRole('heading', { name: 'System disk' }));
  await page.getByText('/dev/xvda').waitFor();
  await openTab(
    page,
    'Snapshots',
    page.getByRole('checkbox', { name: 'Automatic snapshots are on' }),
  );
  await page.getByRole('button', { name: /Snapshot time.*22:00 UTC/ }).waitFor();
  await page.getByRole('heading', { name: /Manual snapshots/ }).waitFor();
  await screenshot(page, 'snapshots-tab');
  await openTab(page, 'Tags', page.getByRole('button', { name: 'Save changes' }));
  await page.locator('input[value="smoke"]').waitFor();
  await openTab(page, 'History', page.getByText('Create instance', { exact: true }));
  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete instance' }));
  log('Connect, Storage, Snapshots, Tags, History and Delete tabs render');
}

async function checkNetworking(page) {
  await openTab(page, 'Networking', page.getByRole('heading', { name: /IPv4 Firewall/ }));
  await page.getByRole('heading', { name: /IPv6 Firewall/ }).waitFor();

  await page.getByRole('button', { name: 'Attach static IP' }).click();
  const attachDialog = page.getByRole('dialog', { name: 'Attach static IP' });
  await attachDialog.getByRole('radio', { name: 'Create a new static IP' }).check();
  await attachDialog.getByRole('textbox', { name: 'Static IP name' }).fill(staticIpName);
  await attachDialog.getByRole('button', { name: 'Attach', exact: true }).click();
  await expectFlash(page, `Attached the static IP ${staticIpName} to ${instanceName}.`);
  await page.getByRole('link', { name: staticIpName }).waitFor();
  await screenshot(page, 'static-ip-attached');

  await page.getByRole('button', { name: 'Detach static IP' }).click();
  const detachDialog = page.getByRole('dialog', { name: `Detach ${staticIpName}?` });
  await detachDialog.getByRole('button', { name: 'Detach', exact: true }).click();
  await expectFlash(page, `Detached the static IP ${staticIpName} from ${instanceName}.`);
  await page.getByRole('button', { name: 'Attach static IP' }).waitFor();
  log('Attached and detached a static IP');

  await page.getByRole('button', { name: 'Add rule' }).first().click();
  const ruleDialog = page.getByRole('dialog', { name: 'Add rule' });
  await ruleDialog.getByRole('textbox', { name: 'Port or range' }).fill('8000-8100');
  await ruleDialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Saved the IPv4 firewall of ${instanceName}.`);
  await page.getByRole('cell', { name: '8000 - 8100', exact: true }).waitFor();
  await screenshot(page, 'networking-tab');
  log('Added an IPv4 firewall rule');
}

async function stopStartAndDelete(page) {
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expectFlash(page, `Stopping ${instanceName}.`);
  await page.getByRole('button', { name: 'Start', exact: true }).waitFor();
  await page.getByText('Stopped', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expectFlash(page, `Starting ${instanceName}.`);
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
  await page.getByText('Running', { exact: true }).first().waitFor();
  log('Stopped and started the instance');

  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete instance' }));
  await page.getByRole('button', { name: 'Delete instance' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete instance ${instanceName}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the instance ${instanceName}.`);
  await page.getByRole('searchbox', { name: 'Filter by name, location, tag, or type' }).waitFor();
  await page.getByRole('link', { name: instanceName }).waitFor({ state: 'detached' });
  log('Deleted the instance');
}

async function changeNetworkingType(page) {
  const { instance } = await api('GET', `/lightsail/instances/${instanceName}`);
  await api('POST', '/lightsail/domains', { domainName: zoneName });
  await api('POST', `/lightsail/domains/${zoneName}/entries`, {
    name: `www.${zoneName}`,
    type: 'A',
    target: instance.publicIpAddress,
    isAlias: false,
  });
  const steps = page.getByRole('heading', { level: 1, name: 'Change networking type' });
  await openPage(page, `${BASE_URL}${instancePath}/networking-type`, steps);
  await page.getByRole('radio', { name: /^IPv6-only/, checked: true }).waitFor();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { name: 'Attached resources' }).waitFor();
  await page.getByText('These use the IPv4 address that is removed').waitFor();
  await page.getByText(`www.${zoneName}`).waitFor();
  await screenshot(page, 'networking-type-resources');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('Dual-stack to IPv6-only').waitFor();
  await screenshot(page, 'networking-type-confirm');
  await page.getByRole('button', { name: 'Confirm changes', exact: true }).click();
  await expectFlash(page, `Changed the networking type of ${instanceName} to IPv6-only.`);
  await page.getByText('IPv6-only', { exact: true }).waitFor();

  await openPage(page, `${BASE_URL}${instancePath}/networking-type`, steps);
  await page.getByRole('radio', { name: /^Dual-stack/, checked: true }).waitFor();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm changes', exact: true }).click();
  await expectFlash(page, `Changed the networking type of ${instanceName} to Dual-stack.`);

  await page.getByText('IPv6 networking', { exact: true }).last().click();
  await expectFlash(page, `Turned off IPv6 networking for ${instanceName}.`);
  await page.getByText('IPv4-only', { exact: true }).waitFor();
  await screenshot(page, 'networking-ipv4-only');
  log('Changed the networking type to IPv6-only and back, and turned IPv6 off');
}

async function createAndDeleteKeyPair(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/instances/ssh-keys`,
    page.getByRole('heading', { level: 1, name: /SSH keys/ }),
  );
  await page.getByRole('button', { name: 'Create key', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create custom key' });
  await dialog.getByRole('textbox', { name: 'Key pair name' }).fill(keyPairName);
  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Create key pair' }).click();
  const download = await downloadPromise;
  if (download.suggestedFilename() !== `${keyPairName}.pem`) {
    problems.push(`the private key downloaded as ${download.suggestedFilename()}`);
  }
  await expectFlash(page, `Created the key pair ${keyPairName}`);
  await page.getByRole('radio', { name: `Select ${keyPairName}` }).check();
  await screenshot(page, 'ssh-keys');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const deleteDialog = page.getByRole('dialog', { name: `Delete ${keyPairName}?` });
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the key pair ${keyPairName}.`);
  log('Created, downloaded and deleted a key pair');
}

async function cleanUp() {
  const steps = [
    // It has automatic snapshots, and without this the emulator refuses the delete
    () =>
      api(
        'DELETE',
        `/lightsail/instances/${encodeURIComponent(instanceName)}?forceDeleteAddOns=true`,
      ),
    () => api('POST', `/lightsail/static-ips/${encodeURIComponent(staticIpName)}/detach`),
    () => api('DELETE', `/lightsail/static-ips/${encodeURIComponent(staticIpName)}`),
    () => api('DELETE', `/lightsail/key-pairs/${encodeURIComponent(keyPairName)}`),
    () => api('DELETE', `/lightsail/domains/${zoneName}`),
  ];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      // The resource is already gone or was never made; the next step still runs
      void error;
    }
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let page;
  try {
    page = await browser.newPage({ ...PAGE_OPTIONS, acceptDownloads: true });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createInstanceInForm(page);
    await checkTabs(page);
    await checkNetworking(page);
    await changeNetworkingType(page);
    await stopStartAndDelete(page);
    await createAndDeleteKeyPair(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
    if (page) await screenshot(page, 'failure').catch(() => {});
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[lightsail-instances smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
