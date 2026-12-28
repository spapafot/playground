// Browser smoke test for Launch an instance, Create launch template, launch from a template and
// Modify template (Create new version). Needs the API, the web dev server and the emulator
// running. It launches two t3.micro instances (us-east-1a/b) and removes everything it creates:
// the instances and their root volumes, the launch-wizard group, the key pair and the template.
// Usage: node scripts/smoke/ec2-launch.mjs [screenshot directory]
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
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-launch');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const instanceName = `lc-ec2-launch-smoke-${suffix}`;
const keyName = `lc-ec2-launch-smoke-key-${suffix}`;
const templateName = `lc-ec2-launch-smoke-lt-${suffix}`;
const roleName = `lc-ec2-launch-smoke-role-${suffix}`;

const problems = [];
const transientProblems = [];
const instanceIds = [];
const groupIds = [];
let launchTemplateId = '';
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[ec2-launch smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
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
    if (!url.includes('/api/') || response.status() < 400) return;
    recordProblem(`API ${response.request().method()} ${url} -> ${response.status()}`);
  });
}

async function openPage(page, url, readyLocator) {
  const transientErrorsBefore = transientErrorCount;
  await page.goto(url);
  try {
    await readyLocator.waitFor({ timeout: STEP_TIMEOUT_MS });
  } catch (error) {
    if (transientErrorCount === transientErrorsBefore) throw error;
    log(`Dev server re-bundled its dependencies; reloading ${url}`);
    await page.goto(url);
    await readyLocator.waitFor({ timeout: STEP_TIMEOUT_MS });
  }
}

async function warmUp(page) {
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of ['/ec2/instances/launch', '/ec2/launch-templates/create']) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

/** About 1,400 options scroll virtually, so the select's filter brings the wanted one into view. */
async function chooseInstanceType(page, instanceType) {
  await page.getByRole('button', { name: /^Instance type/ }).click();
  await page.keyboard.type(instanceType);
  await page
    .getByRole('option', { name: new RegExp(`^${instanceType.replace('.', '\\.')}`) })
    .first()
    .click();
}

async function chooseAdvanced(page, field, option) {
  await page.getByRole('button', { name: new RegExp(`^${field}`) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Clicks Launch and records what the API launched, for the clean-up. */
async function launchAndRecord(page, launchButton) {
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/ec2/launch') && response.request().method() === 'POST',
    { timeout: STEP_TIMEOUT_MS },
  );
  await launchButton.click();
  const response = await responsePromise;
  const body = await response.json();
  if (!response.ok()) throw new Error(`Launch failed: ${JSON.stringify(body)}`);
  instanceIds.push(...body.launch.instanceIds);
  if (body.launch.securityGroupId) groupIds.push(body.launch.securityGroupId);
  await page.getByText(/Successfully initiated launch of instance/).waitFor();
  return body.launch.instanceIds[0];
}

async function launchInstance(page) {
  log('Launch an instance');
  await openPage(
    page,
    `${BASE_URL}/ec2/instances/launch`,
    page.getByRole('heading', { level: 1, name: /Launch an instance/ }),
  );
  await expectTitle(page, 'Launch an instance | EC2');
  await page.getByText('al2023-ami-2023.8.20251104.0-kernel-6.18').first().waitFor();
  await page.getByPlaceholder('e.g. My Web Server').fill(instanceName);
  await screenshot(page, 'launch-form');

  log('Instance type options');
  await page.getByRole('button', { name: /^Instance type/ }).click();
  // About 1,400 options scroll virtually, so the filter brings the wanted ones into view
  await page.keyboard.type('t3.');
  await page
    .getByRole('option', { name: /^t3\.micro/ })
    .first()
    .waitFor();
  await screenshot(page, 'instance-type-options');
  await page.keyboard.press('Escape');

  log('Instance type finder: only types that run the AMI');
  await page.getByRole('button', { name: 'Get advice' }).click();
  const finder = page.getByRole('dialog', { name: 'Get advice on instance type selection' });
  await finder.getByRole('button', { name: /^CPU manufacturer/ }).click();
  await page.getByRole('option', { name: 'AWS', exact: true }).click();
  await finder.getByRole('button', { name: 'Get instance type advice' }).click();
  await finder.getByText('No matching instance types').waitFor();
  await screenshot(page, 'instance-type-finder-empty');
  await finder.getByRole('button', { name: 'Try again' }).click();
  await finder.getByRole('button', { name: /^CPU manufacturer/ }).click();
  await page.getByRole('option', { name: 'No preference' }).click();
  await finder.getByRole('button', { name: /^Add parameters/ }).click();
  await page.getByRole('option', { name: 'Memory (GiB)' }).click();
  await finder.getByRole('button', { name: 'Add', exact: true }).click();
  await finder.getByRole('spinbutton', { name: 'Memory (GiB) minimum' }).fill('1');
  await finder.getByRole('spinbutton', { name: 'Memory (GiB) maximum' }).fill('1');
  await finder.getByRole('button', { name: 'Get instance type advice' }).click();
  await finder.getByRole('radio', { name: 'Select t3.micro' }).check();
  await screenshot(page, 'instance-type-finder-results');
  await finder.getByRole('button', { name: 'Select instance type' }).click();
  await page
    .getByRole('button', { name: /^Instance type/ })
    .filter({ hasText: 't3.micro' })
    .waitFor();

  log('Create new key pair');
  await page.getByText('Create new key pair', { exact: true }).click();
  const keyDialog = page.getByRole('dialog', { name: 'Create key pair' });
  await keyDialog.getByPlaceholder('Enter key pair name').fill(keyName);
  const downloadPromise = page.waitForEvent('download');
  await keyDialog.getByRole('button', { name: 'Create key pair' }).click();
  const download = await downloadPromise;
  if (download.suggestedFilename() !== `${keyName}.pem`) {
    throw new Error(`Unexpected key file: ${download.suggestedFilename()}`);
  }
  await page.getByText(`Successfully created key pair ${keyName}`).waitFor();

  log('Network settings edit view');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('checkbox', { name: /Allow HTTP traffic/ }).check();
  await screenshot(page, 'network-settings-edit');

  log('Advanced network configuration: a described interface with a second address, and one more');
  await page.getByText('Advanced network configuration', { exact: true }).click();
  await page.getByRole('button', { name: 'Add network interface' }).click();
  await page.getByRole('textbox', { name: 'Description' }).fill('web');
  await page.getByRole('spinbutton', { name: 'Secondary IP' }).fill('1');
  await page.getByRole('button', { name: 'Add network interface' }).click();
  await page.getByText('t3.micro supports up to 2 network interfaces.').waitFor();
  await screenshot(page, 'network-interfaces');

  log('Storage: a second volume, then its advanced view');
  await page.getByRole('button', { name: 'Add new volume' }).click();
  await page.getByRole('spinbutton', { name: 'Storage size for /dev/sdf' }).fill('5');
  await page.getByText('2 volume(s) - 13 GiB').waitFor();
  await page.getByText('Advanced', { exact: true }).click();
  await page.getByText('Volume 2 (Custom)').waitFor();
  await screenshot(page, 'storage-advanced');

  log('Advanced details: stop protection, credits, Spot and one thread per core');
  await page.getByText('Advanced details', { exact: true }).click();
  await chooseAdvanced(page, 'Stop protection', 'Enable');
  await chooseAdvanced(page, 'Credit specification', 'Standard');
  await page.getByRole('radio', { name: /^Spot instances/ }).check();
  await page.getByText('Customize Spot Instance options').click();
  await page.getByRole('radio', { name: 'Specify CPU options' }).check();
  await chooseAdvanced(page, 'Threads per core', '1');

  log('Advanced details: create a role for EC2 and choose its instance profile');
  const newPage = page.context().waitForEvent('page');
  await page.getByRole('link', { name: /Create new IAM profile/ }).click();
  const rolePage = await newPage;
  watchForProblems(rolePage);
  await rolePage
    .getByRole('button', { name: /Service or use case/ })
    .filter({ hasText: 'EC2' })
    .waitFor();
  await rolePage.getByRole('button', { name: 'Next', exact: true }).click();
  await rolePage.getByRole('button', { name: 'Next', exact: true }).click();
  await rolePage.getByRole('textbox', { name: 'Role name' }).fill(roleName);
  await rolePage.getByRole('button', { name: 'Create role' }).click();
  await rolePage.getByText(`:instance-profile/${roleName}`).waitFor();
  await screenshot(rolePage, 'role-for-ec2');
  await rolePage.close();
  await page.getByRole('button', { name: 'Refresh IAM instance profile' }).click();
  await page.getByRole('button', { name: /^IAM instance profile/ }).click();
  await page.getByRole('option').filter({ hasText: roleName }).click();
  await screenshot(page, 'advanced-details');

  log('Preview code');
  await page.getByRole('button', { name: 'Preview code' }).click();
  const previewDialog = page.getByRole('dialog', { name: 'Preview code' });
  await previewDialog.getByText(/aws ec2 run-instances/).waitFor();
  await screenshot(page, 'preview-code');
  await previewDialog.getByRole('button', { name: 'Close', exact: true }).click();

  log('Launch');
  const instanceId = await launchAndRecord(
    page,
    page.getByRole('button', { name: 'Launch instance', exact: true }),
  );
  await screenshot(page, 'launch-success');
  log(`Launched ${instanceId}`);
  return instanceId;
}

async function launchMoreLikeThis(page, instanceId) {
  log('Launch more like this');
  await openPage(
    page,
    `${BASE_URL}/ec2/instances/launch?fromInstanceId=${instanceId}`,
    page.getByRole('heading', { level: 1, name: /Launch an instance/ }),
  );
  await page
    .getByPlaceholder('e.g. My Web Server')
    .and(page.locator(`[value="${instanceName}"]`))
    .waitFor();
  await screenshot(page, 'launch-more-like-this');
}

async function createTemplate(page) {
  log('Create launch template');
  await openPage(
    page,
    `${BASE_URL}/ec2/launch-templates/create`,
    page.getByRole('heading', { level: 1, name: 'Create launch template' }),
  );
  await expectTitle(page, 'Create launch template | EC2');
  await page.getByPlaceholder('MyTemplate').fill(templateName);
  await page.getByPlaceholder('A prod webserver for MyApp').fill('smoke');
  log('Quick Start tiles');
  await page.getByRole('radio', { name: 'Red Hat' }).click();
  await page.getByText('RHEL-10.0.0_HVM-20250513-0-Hourly2-GP3').first().waitFor();
  await page.getByRole('radio', { name: 'SUSE Linux' }).click();
  await page.getByText('suse-sles-16-0-v20251104-hvm-ssd').first().waitFor();
  await page.getByRole('radio', { name: 'Ubuntu' }).click();
  await page.getByText('ubuntu', { exact: true }).waitFor();
  await screenshot(page, 'ubuntu-tile');
  await page.getByRole('radio', { name: 'Amazon Linux' }).click();
  await page.getByText('al2023-ami-2023.8.20251104.0-kernel-6.18').first().waitFor();
  await chooseInstanceType(page, 't3.micro');
  await page.getByRole('button', { name: 'Add new volume' }).click();
  await page.getByRole('button', { name: 'Add new volume' }).click();
  await page.getByText('Volume 2 (Custom)').waitFor();
  await screenshot(page, 'create-template-form');
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/ec2/launch-templates') &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Create launch template' }).click();
  const body = await (await responsePromise).json();
  launchTemplateId = body.launchTemplate.launchTemplateId;
  await page.getByText(`Successfully created ${templateName}`).waitFor();
  await screenshot(page, 'template-created');
  log(`Created ${launchTemplateId}`);
}

async function launchFromTemplate(page) {
  log('Launch instance from template');
  await openPage(
    page,
    `${BASE_URL}/ec2/instances/launch?launchTemplateId=${launchTemplateId}`,
    page.getByRole('heading', { level: 1, name: /Launch an instance/ }),
  );
  await page
    .getByRole('button', { name: /^Source template version/ })
    .getByText('1 (Default)')
    .waitFor();
  await page.getByPlaceholder('e.g. My Web Server').fill(`${instanceName}-lt`);
  await screenshot(page, 'launch-from-template');
  await page.getByRole('button', { name: 'Launch instance', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Select an existing key pair or create a key pair',
  });
  await dialog.getByText('Proceed without key pair').waitFor();
  await screenshot(page, 'missing-key-pair-modal');
  await dialog.getByRole('radio', { name: 'Proceed without key pair' }).check();
  const instanceId = await launchAndRecord(
    page,
    dialog.getByRole('button', { name: 'Launch instance' }),
  );
  await screenshot(page, 'launch-from-template-success');
  log(`Launched ${instanceId} from ${launchTemplateId}`);
}

async function createVersion(page) {
  log('Modify template (Create new version)');
  await openPage(
    page,
    `${BASE_URL}/ec2/launch-templates/${launchTemplateId}/create-version`,
    page.getByRole('heading', { level: 1, name: 'Modify template (Create new version)' }),
  );
  await page.getByText('al2023-ami-2023.8.20251104.0-kernel-6.18').first().waitFor();
  await chooseInstanceType(page, 't3.small');
  await screenshot(page, 'create-version-form');
  await page.getByRole('button', { name: 'Create template version' }).click();
  await page.getByText(`Successfully created version 2 of ${templateName}.`).waitFor();
}

async function checkInstances() {
  log('Instances are running');
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  for (;;) {
    const { instances } = await api('GET', '/ec2/instances');
    const states = instanceIds.map(
      (instanceId) => instances.find((item) => item.instanceId === instanceId)?.state,
    );
    if (states.every((state) => state === 'running')) return;
    if (Date.now() > deadline) throw new Error(`Instances did not run: ${states.join(', ')}`);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  }
}

/** Every launch of this script asks for a root volume and one more. */
async function checkVolumes() {
  log('Instances have both volumes');
  for (const instanceId of instanceIds) {
    const { blockDevices } = await api('GET', `/ec2/instances/${instanceId}/block-devices`);
    const devices = blockDevices.map((device) => device.deviceName).sort();
    if (devices.join() !== '/dev/sdf,/dev/xvda') {
      throw new Error(`${instanceId} has the volumes ${devices.join() || 'none'}`);
    }
  }
}

/** What the first launch chose in Advanced details. */
async function checkAdvancedDetails(instanceId) {
  log('The instance has the settings of Advanced details');
  const { instance } = await api('GET', `/ec2/instances/${instanceId}`);
  const { stopProtection, cpuCredits, lifecycle, vcpus } = instance;
  const profileName = instance.iamInstanceProfileArn?.split('/').pop();
  const settings = JSON.stringify({ stopProtection, cpuCredits, lifecycle, vcpus, profileName });
  const expected = JSON.stringify({
    stopProtection: true,
    cpuCredits: 'standard',
    lifecycle: 'spot',
    vcpus: 1,
    profileName: roleName,
  });
  if (settings !== expected) throw new Error(`${instanceId} has ${settings}`);
}

/** The two interfaces of the first launch. */
async function checkInterfaces(instanceId) {
  log('The instance has both network interfaces');
  const { instance } = await api('GET', `/ec2/instances/${instanceId}`);
  const interfaces = instance.networkInterfaces
    .sort((a, b) => a.deviceIndex - b.deviceIndex)
    .map((item) => `${item.description || '-'}:${item.secondaryPrivateIpAddresses.length}`);
  if (interfaces.join() !== 'web:1,-:0') {
    throw new Error(`${instanceId} has the network interfaces ${interfaces.join()}`);
  }
}

async function cleanUp() {
  log('Cleaning up');
  if (instanceIds.length > 0) {
    await api('POST', '/ec2/instances/terminate', { instanceIds }).catch((error) =>
      problems.push(`terminate: ${error.message}`),
    );
  }
  for (const groupId of groupIds) {
    await api('DELETE', `/ec2/security-groups/${groupId}`).catch((error) =>
      problems.push(`delete group: ${error.message}`),
    );
  }
  if (launchTemplateId) await api('DELETE', `/ec2/launch-templates/${launchTemplateId}`);
  await api('DELETE', `/iam/roles/${roleName}`);
  const { keyPairs } = await api('GET', '/ec2/key-pairs');
  const keyPair = keyPairs.find((item) => item.keyName === keyName);
  if (keyPair) await api('DELETE', `/ec2/key-pairs/${keyPair.keyPairId}`);
}

const browser = await chromium.launch({ channel: 'msedge' });
const context = await browser.newContext({ ...PAGE_OPTIONS, acceptDownloads: true });
const page = await context.newPage();
watchForProblems(page);
let failed = false;
try {
  await warmUp(page);
  const instanceId = await launchInstance(page);
  await launchMoreLikeThis(page, instanceId);
  await createTemplate(page);
  await launchFromTemplate(page);
  await createVersion(page);
  await checkInstances();
  await checkVolumes();
  await checkAdvancedDetails(instanceId);
  await checkInterfaces(instanceId);
} catch (error) {
  failed = true;
  console.error(error);
  await screenshot(page, 'failure').catch(() => {});
} finally {
  await cleanUp().catch((error) => problems.push(`clean-up: ${error.message}`));
  await browser.close();
}

if (failed && transientProblems.length > 0) problems.push(...transientProblems);
if (problems.length > 0) {
  console.error(`[ec2-launch smoke] Problems:\n${problems.join('\n')}`);
  process.exitCode = 1;
} else if (failed) {
  process.exitCode = 1;
} else {
  log(`All steps passed. Screenshots in ${screenshotDirectory}`);
}
