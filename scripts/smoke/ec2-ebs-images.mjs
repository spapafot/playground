// Browser smoke test for the EC2 Volumes, Snapshots, AMIs, AMI Catalog and Settings screens.
// Needs the API, the web dev server and the emulator running. It launches one instance with the
// SDK (the launch page belongs to another area) to attach a volume to, snapshot and image, and
// terminates it at the end. Its AMIs are copied, shared, tagged, disabled and deregistered in the browser. Usage: node scripts/smoke/ec2-ebs-images.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  DeleteSnapshotCommand,
  DeleteVolumeCommand,
  DeregisterImageCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeSnapshotsCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const AVAILABILITY_ZONE = 'us-east-1a';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const VOLUME_ID_PATTERN = /vol-[0-9a-f]+/;
const SNAPSHOT_ID_PATTERN = /snap-[0-9a-f]+/g;
const ONE_YEAR_MS = 365 * 86_400_000;
const IMAGE_ID_PATTERN = /ami-[0-9a-f]+/g;
const SHARED_ACCOUNT_ID = '111122223333';

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-ebs-images');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const namePrefix = `lc-ec2-ebs-smoke-${suffix}`;
const instanceName = `${namePrefix}-instance`;
const volumeName = `${namePrefix}-volume`;
const imageName = `${namePrefix}-ami`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let instanceId = '';
let volumeId = '';
let encryptionWasEnabled = false;
const snapshotIds = [];
const imageIds = [];

function log(message) {
  console.log(`[ec2-ebs-images smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function readCredentials() {
  const text = readFileSync(path.join(emulatorDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) =>
    text
      .split(/\r?\n/)
      .find((line) => line.trim().startsWith(key))
      ?.split('=')[1]
      ?.trim();
  return {
    accessKeyId: value('aws_access_key_id'),
    secretAccessKey: value('aws_secret_access_key'),
  };
}

function createEc2Client() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return new EC2Client({
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  });
}

const ec2 = createEc2Client();

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

async function launchInstance() {
  const images = await ec2.send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  const imageId = images.Images?.[0]?.ImageId;
  if (!imageId) throw new Error('The emulator has no Amazon Linux 2023 x86_64 AMI.');
  const run = await ec2.send(
    new RunInstancesCommand({
      ImageId: imageId,
      InstanceType: INSTANCE_TYPE,
      MinCount: 1,
      MaxCount: 1,
      Placement: { AvailabilityZone: AVAILABILITY_ZONE },
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: instanceName }] },
      ],
    }),
  );
  instanceId = run.Instances?.[0]?.InstanceId ?? '';
  await sleep(SETTLE_MS);
  log(`Launched ${instanceId} (${instanceName})`);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const request = response.request();
    if (!response.url().includes('/api/') || response.status() < 400) return;
    recordProblem(`API ${request.method()} ${response.url()} -> ${response.status()}`);
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'unknown';
    if (request.url().includes('/api/') && reason !== 'net::ERR_ABORTED') {
      recordProblem(`API request failed: ${request.method()} ${request.url()} (${reason})`);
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
      '/ec2/volumes',
      '/ec2/volumes/create',
      '/ec2/volumes/attach',
      '/ec2/volumes/vol-0000000000000ffff',
      '/ec2/volumes/vol-0000000000000ffff/modify',
      '/ec2/volumes/vol-0000000000000ffff/copy',
      '/ec2/snapshots',
      '/ec2/snapshots/create',
      '/ec2/snapshots/snap-0000000000000ffff',
      '/ec2/snapshots/snap-0000000000000ffff/copy',
      '/ec2/snapshots/snap-0000000000000ffff/create-image',
      '/ec2/snapshots/snap-0000000000000ffff/permissions',
      '/ec2/amis',
      '/ec2/amis/ami-0000000000000ffff',
      '/ec2/amis/ami-0000000000000ffff/copy',
      '/ec2/amis/ami-0000000000000ffff/permissions',
      '/ec2/ami-catalog',
      '/ec2/settings',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function flashText(page, pattern) {
  const flash = page.getByText(pattern).first();
  await flash.waitFor({ timeout: STEP_TIMEOUT_MS });
  return (await flash.textContent()) ?? '';
}

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

/** The dropdown buttons, not the sortable column headers of the same name. */
function menuButton(page, name) {
  return page
    .locator('button[aria-haspopup]')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .first();
}

async function chooseAction(page, item) {
  await menuButton(page, 'Actions').click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function chooseOption(page, fieldName, optionName) {
  await page.getByRole('button', { name: fieldName }).first().click();
  await page.getByRole('option', { name: optionName }).first().click();
}

async function createVolume(page) {
  log('Volumes list and Create volume');
  await openPage(
    page,
    `${BASE_URL}/ec2/volumes`,
    page.getByRole('heading', { level: 1, name: /Volumes/ }),
  );
  await expectTitle(page, 'Volumes | EC2');
  await screenshot(page, 'volumes-list');
  await page.getByRole('button', { name: 'Create volume' }).last().click();
  await page.getByText('Min: 3000 IOPS, Max: 80000 IOPS.').waitFor();
  await page.getByRole('spinbutton', { name: 'Size (GiB)' }).fill('10');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('Name');
  await page.getByPlaceholder('Enter value').fill(volumeName);
  await screenshot(page, 'create-volume');
  await page.getByRole('button', { name: 'Create volume', exact: true }).click();
  const flash = await flashText(page, /Successfully created volume vol-/);
  volumeId = flash.match(VOLUME_ID_PATTERN)?.[0] ?? '';
  log(`Created ${volumeId}`);
  const row = page.getByRole('row').filter({ hasText: volumeId });
  await row.getByText('Available').waitFor();
  await page.getByRole('checkbox', { name: volumeId }).check();
  await page.getByText('Status checks').first().waitFor();
  await screenshot(page, 'volumes-split-panel');
}

async function modifyVolume(page) {
  log(`Modify ${volumeId}`);
  await chooseAction(page, 'Modify volume');
  await page.getByRole('heading', { level: 1, name: 'Modify volume' }).waitFor();
  await page.getByRole('spinbutton', { name: 'Size (GiB)' }).fill('20');
  await screenshot(page, 'modify-volume');
  await page.getByRole('button', { name: 'Modify', exact: true }).click();
  await flashText(page, `Successfully modified volume ${volumeId}.`);
  await page.getByText('Volume modification').waitFor();
  await page.getByText('Completed').first().waitFor();
  await page.getByText('gp3, 20 GiB, 3000 IOPS, 125 MiB/s').waitFor();
  await screenshot(page, 'volume-detail-modified');
}

async function attachVolume(page) {
  log(`Attach ${volumeId} to ${instanceId}`);
  await chooseAction(page, 'Attach volume');
  await page.getByRole('heading', { level: 1, name: 'Attach volume' }).waitFor();
  await chooseOption(page, /^Instance/, new RegExp(instanceId));
  if ((await page.getByRole('textbox', { name: 'Device name' }).inputValue()) !== '/dev/sdf') {
    throw new Error('Attach volume did not suggest /dev/sdf');
  }
  await screenshot(page, 'attach-volume');
  await page.getByRole('button', { name: 'Attach volume', exact: true }).click();
  await flashText(page, `Successfully attached volume ${volumeId} to instance ${instanceId}.`);
  await page
    .getByText(/\/dev\/sdf \(attached\)/)
    .first()
    .waitFor();
  await screenshot(page, 'volume-detail-attached');
}

async function createSnapshots(page) {
  log('Create snapshot from the volume');
  await chooseAction(page, 'Create snapshot');
  await page.getByRole('heading', { level: 1, name: 'Create snapshot' }).waitFor();
  await page.getByText(`${volumeId} (${volumeName})`).waitFor();
  await page.getByRole('textbox', { name: 'Description' }).fill(`${namePrefix} volume`);
  await screenshot(page, 'create-snapshot');
  await page.getByRole('button', { name: 'Create snapshot', exact: true }).click();
  const flash = await flashText(page, /Successfully created snapshot snap-/);
  snapshotIds.push(...(flash.match(SNAPSHOT_ID_PATTERN) ?? []));

  log('Create snapshots from the instance');
  // The message can show before the form page has gone: its own button would create another one
  await page.getByRole('heading', { level: 1, name: /Snapshots/ }).waitFor();
  await page.getByRole('button', { name: 'Create snapshot', exact: true }).last().click();
  await page.getByRole('radio', { name: /Instance/ }).check();
  await chooseOption(page, /^Instance ID/, new RegExp(instanceId));
  await page.getByRole('checkbox', { name: /Exclude root volume/ }).check();
  await page.getByRole('textbox', { name: 'Description' }).fill(`${namePrefix} instance`);
  await screenshot(page, 'create-snapshot-instance');
  await page.getByRole('button', { name: 'Create snapshot', exact: true }).click();
  const instanceFlash = await flashText(page, /Successfully created snapshots? snap-/);
  snapshotIds.push(...(instanceFlash.match(SNAPSHOT_ID_PATTERN) ?? []));
  log(`Created snapshots ${snapshotIds.join(', ')}`);
  for (const snapshotId of snapshotIds) {
    await page
      .getByRole('row')
      .filter({ hasText: snapshotId })
      .getByText('Available (100%)')
      .waitFor();
  }
  await screenshot(page, 'snapshots-list');
}

async function copySnapshot(page) {
  const [sourceId] = snapshotIds;
  log(`Copy ${sourceId}`);
  await page.getByRole('checkbox', { name: sourceId }).check();
  await chooseAction(page, 'Copy snapshot');
  await page.getByRole('heading', { level: 1, name: 'Copy snapshot' }).waitFor();
  await screenshot(page, 'copy-snapshot');
  await page.getByRole('button', { name: 'Copy snapshot', exact: true }).click();
  const flash = await flashText(page, /Successfully copied snapshot/);
  const copyId = flash.match(SNAPSHOT_ID_PATTERN)?.[1];
  if (copyId) snapshotIds.push(copyId);
}

async function openSnapshot(page, snapshotId) {
  await openPage(
    page,
    `${BASE_URL}/ec2/snapshots/${snapshotId}`,
    page.getByRole('heading', { level: 1, name: new RegExp(snapshotId) }),
  );
}

async function createFromSnapshot(page) {
  const [snapshotId] = snapshotIds;
  log(`Create a volume and an AMI from ${snapshotId}`);
  await openSnapshot(page, snapshotId);
  await chooseAction(page, 'Create volume from snapshot');
  await page.getByRole('button', { name: new RegExp(snapshotId) }).waitFor();
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('Name');
  await page.getByPlaceholder('Enter value').fill(`${namePrefix}-restored`);
  await screenshot(page, 'create-volume-from-snapshot');
  await page.getByRole('button', { name: 'Create volume', exact: true }).click();
  await flashText(page, /Successfully created volume/);

  await openSnapshot(page, snapshotId);
  await chooseAction(page, 'Create image from snapshot');
  await page.getByRole('heading', { level: 1, name: 'Create image from snapshot' }).waitFor();
  await page.getByRole('textbox', { name: 'Image name' }).fill(`${namePrefix}-from-snapshot`);
  await screenshot(page, 'create-image-from-snapshot');
  await page.getByRole('button', { name: 'Create image', exact: true }).click();
  const flash = await flashText(page, /Successfully created AMI/);
  const [imageId] = flash.match(IMAGE_ID_PATTERN) ?? [];
  if (!imageId) throw new Error(`No AMI ID in the message: ${flash}`);
  await page.getByRole('heading', { level: 1, name: new RegExp(imageId) }).waitFor();
  // The AMI would keep the snapshot from being deleted
  await ec2.send(new DeregisterImageCommand({ ImageId: imageId }));
}

async function manageSnapshotSettings(page) {
  const snapshotId = snapshotIds.at(-1);
  log(`Permissions, fast restore, lock and archive of ${snapshotId}`);
  await openSnapshot(page, snapshotId);
  await screenshot(page, 'snapshot-settings');
  await chooseAction(page, 'Modify permissions');
  await page.getByRole('button', { name: 'Add account ID' }).click();
  await page.getByRole('textbox', { name: /AWS account ID/ }).fill(SHARED_ACCOUNT_ID);
  await screenshot(page, 'snapshot-permissions');
  await page.getByRole('button', { name: 'Modify permissions', exact: true }).click();
  await flashText(page, /Successfully updated the permissions/);
  await page.getByText(SHARED_ACCOUNT_ID).waitFor();

  await chooseAction(page, 'Manage fast snapshot restore');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: new RegExp(AVAILABILITY_ZONE) }).check();
  await screenshot(page, 'snapshot-fast-restore');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Enabled', { exact: true }).first().waitFor();

  await chooseAction(page, 'Manage snapshot lock');
  await dialog.getByRole('spinbutton', { name: 'Lock duration (days)' }).fill('1');
  await screenshot(page, 'snapshot-lock');
  await dialog.getByRole('button', { name: 'Lock snapshot' }).click();
  await page.getByText('Locked in governance mode').first().waitFor();
  await chooseAction(page, 'Manage snapshot lock');
  await dialog.getByRole('radio', { name: /Compliance mode/ }).check();
  await screenshot(page, 'snapshot-lock-compliance');
  await dialog.getByRole('button', { name: 'Unlock snapshot' }).click();
  await page.getByText('Not locked').waitFor();

  await chooseAction(page, 'Archive snapshot');
  await dialog.getByRole('button', { name: 'Archive snapshot' }).click();
  await page.getByRole('tab', { name: 'Storage tier' }).click();
  await page.getByText('Archive', { exact: true }).first().waitFor();
  await screenshot(page, 'snapshot-archived');
  await chooseAction(page, 'Restore snapshot from archive');
  await dialog.getByRole('radio', { name: /Permanent/ }).check();
  await screenshot(page, 'snapshot-restore');
  await dialog.getByRole('button', { name: 'Restore snapshot' }).click();
  await page.getByText('Standard', { exact: true }).first().waitFor();
}

async function copyVolume(page) {
  log(`Auto-enabled I/O and a copy of ${volumeId}`);
  await openPage(
    page,
    `${BASE_URL}/ec2/volumes/${volumeId}`,
    page.getByRole('heading', { level: 1, name: new RegExp(volumeId) }),
  );
  await chooseAction(page, 'Manage auto-enabled I/O');
  await page.getByRole('dialog').getByRole('checkbox').check();
  await screenshot(page, 'volume-auto-enabled-io');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await flashText(page, /Successfully updated auto-enabled I\/O/);
  await chooseAction(page, 'Copy volume');
  await page.getByRole('heading', { level: 1, name: 'Copy volume' }).waitFor();
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('Name');
  await page.getByPlaceholder('Enter value').fill(`${namePrefix}-copy`);
  await screenshot(page, 'copy-volume');
  await page.getByRole('button', { name: 'Copy volume', exact: true }).click();
  await flashText(page, /Successfully copied volume/);
}

async function deleteSnapshots(page) {
  log(`Delete ${snapshotIds.join(', ')}`);
  await openPage(
    page,
    `${BASE_URL}/ec2/snapshots`,
    page.getByRole('heading', { level: 1, name: /Snapshots/ }),
  );
  for (const snapshotId of snapshotIds) {
    await page.getByRole('checkbox', { name: snapshotId }).check();
  }
  await chooseAction(page, 'Delete snapshot');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await flashText(page, /Successfully deleted/);
  snapshotIds.length = 0;
}

async function detachAndDeleteVolume(page) {
  log(`Detach and delete ${volumeId}`);
  await openPage(
    page,
    `${BASE_URL}/ec2/volumes/${volumeId}`,
    page.getByRole('heading', { level: 1, name: new RegExp(volumeId) }),
  );
  await chooseAction(page, 'Detach volume');
  await page.getByRole('dialog').getByRole('button', { name: 'Detach', exact: true }).click();
  await flashText(page, `Successfully detached volume ${volumeId}.`);
  await page.getByText('Available').first().waitFor();
  await chooseAction(page, 'Delete volume');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await flashText(page, `Successfully deleted volume ${volumeId}.`);
  await page.getByRole('heading', { level: 1, name: /Volumes/ }).waitFor();
  volumeId = '';
}

async function waitForAvailableImage(imageId) {
  for (let attempt = 0; attempt < STEP_TIMEOUT_MS / SETTLE_MS; attempt += 1) {
    const { image } = await api('GET', `/ec2/images/${imageId}`);
    if (image.state === 'available') return;
    await sleep(SETTLE_MS);
  }
  throw new Error(`${imageId} did not become available`);
}

async function deregisterImage(page, imageId) {
  await chooseAction(page, 'Deregister AMI');
  const dialog = page.getByRole('dialog', { name: 'Deregister AMI' });
  await dialog.getByRole('checkbox', { name: /Delete associated snapshots/ }).check();
  await dialog.getByPlaceholder('deregister').fill('deregister');
  await screenshot(page, `deregister-${imageId}`);
  await dialog.getByRole('button', { name: 'Deregister AMI', exact: true }).click();
  await flashText(page, new RegExp(`Successfully deregistered AMI ${imageId} and deleted`));
}

async function setImageEnabled(page, imageId, action, done) {
  await chooseAction(page, action);
  const dialog = page.getByRole('dialog', { name: action });
  await screenshot(page, action.toLowerCase().replaceAll(' ', '-'));
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await flashText(page, `Successfully ${done} AMI ${imageId}.`);
}

async function disableAndEnableImage(page, imageId) {
  log(`Disable ${imageId}, find it under Disabled images and enable it again`);
  await setImageEnabled(page, imageId, 'Disable AMI', 'disabled');
  await openPage(
    page,
    `${BASE_URL}/ec2/instances/launch?imageId=${imageId}`,
    page.getByText(`The AMI ${imageId} is disabled`),
  );
  await openPage(
    page,
    `${BASE_URL}/ec2/amis`,
    page.getByRole('heading', { level: 1, name: /Amazon Machine Images/ }),
  );
  await chooseOption(page, /AMI scope/, 'Disabled images');
  const row = page.getByRole('row').filter({ hasText: imageId });
  await row.getByText('Disabled', { exact: true }).waitFor();
  await row.getByRole('radio').check();
  await page.getByRole('button', { name: 'Launch instance from AMI', disabled: true }).waitFor();
  await screenshot(page, 'amis-disabled');
  await setImageEnabled(page, imageId, 'Enable AMI', 'enabled');
  await row.waitFor({ state: 'detached' });
}

async function manageImages(page) {
  log('Own AMIs: copy, permissions, tags, deregister');
  const { imageId } = await api('POST', '/ec2/images', {
    instanceId,
    name: imageName,
    noReboot: true,
    tags: [{ key: 'Name', value: imageName }],
  });
  imageIds.push(imageId);
  await waitForAvailableImage(imageId);
  await openPage(
    page,
    `${BASE_URL}/ec2/amis`,
    page.getByRole('heading', { level: 1, name: /Amazon Machine Images/ }),
  );
  const row = page.getByRole('row').filter({ hasText: imageId });
  await row.getByText('Available').waitFor();
  await row.getByRole('radio').check();
  await screenshot(page, 'amis-own');

  await page.getByRole('button', { name: 'Recycle Bin' }).waitFor();

  log(`Deprecate ${imageId}`);
  await chooseAction(page, 'Manage AMI deprecation');
  const deprecation = page.getByRole('dialog', { name: 'Manage AMI deprecation' });
  await deprecation.getByRole('checkbox', { name: /Enable/ }).check();
  const [nextYear] = new Date(Date.now() + ONE_YEAR_MS).toISOString().split('-');
  const dateTimeInput = (part) =>
    deprecation.locator(`input[aria-label="Deprecation date and time: ${part}"]`);
  await dateTimeInput('date').fill(`${nextYear}/12/31`);
  await dateTimeInput('time').fill('10:00:00');
  await screenshot(page, 'manage-ami-deprecation');
  await deprecation.getByRole('button', { name: 'Save', exact: true }).click();
  await flashText(page, `Successfully set the deprecation time of AMI ${imageId}.`);

  log(`Copy ${imageId}`);
  await chooseAction(page, 'Copy AMI');
  await page.getByRole('heading', { level: 1, name: 'Copy AMI' }).waitFor();
  await expectTitle(page, 'Copy AMI | EC2');
  await page.getByRole('checkbox', { name: /Copy tags from source AMI/ }).check();
  await screenshot(page, 'copy-ami');
  await page.getByRole('button', { name: 'Copy AMI', exact: true }).click();
  const copyFlash = await flashText(page, /Successfully started copying AMI/);
  const copyId = copyFlash.match(IMAGE_ID_PATTERN)?.[1] ?? '';
  if (!copyId) throw new Error(`Copy AMI did not name the copy: ${copyFlash}`);
  imageIds.push(copyId);
  await waitForAvailableImage(copyId);

  log(`Edit AMI permissions of ${imageId}`);
  await openPage(
    page,
    `${BASE_URL}/ec2/amis/${imageId}`,
    page.getByRole('heading', { level: 1, name: imageId }),
  );
  await chooseAction(page, 'Edit AMI permissions');
  await page.getByRole('heading', { level: 1, name: 'Edit AMI permissions' }).waitFor();
  await page.getByRole('radio', { name: /Public/ }).check();
  await page.getByRole('button', { name: 'Add account ID' }).click();
  await page.getByPlaceholder('123456789012').fill(SHARED_ACCOUNT_ID);
  await screenshot(page, 'edit-ami-permissions');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await flashText(page, `Successfully updated the permissions of AMI ${imageId}.`);
  await page.getByRole('heading', { level: 1, name: imageId }).waitFor();
  await page.getByText('Public', { exact: true }).first().waitFor();
  const { launchPermissions } = await api('GET', `/ec2/images/${imageId}/launch-permissions`);
  if (!launchPermissions.public || launchPermissions.accountIds[0] !== SHARED_ACCOUNT_ID) {
    throw new Error(`Unexpected launch permissions ${JSON.stringify(launchPermissions)}`);
  }

  log(`Manage tags of ${imageId}`);
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').last().fill('smoke');
  await dialog.getByPlaceholder('Enter value').last().fill('yes');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await flashText(page, 'Tags saved successfully.');
  await page.getByText('smoke', { exact: true }).first().waitFor();
  await screenshot(page, 'ami-detail-tagged');

  await disableAndEnableImage(page, imageId);

  log(`Deregister ${copyId} from its detail page`);
  await openPage(
    page,
    `${BASE_URL}/ec2/amis/${copyId}`,
    page.getByRole('heading', { level: 1, name: copyId }),
  );
  await deregisterImage(page, copyId);
  await page.getByRole('heading', { level: 1, name: /Amazon Machine Images/ }).waitFor();

  log(`Deregister ${imageId} from the list`);
  const ownRow = page.getByRole('row').filter({ hasText: imageId });
  await ownRow.getByRole('radio').check();
  await deregisterImage(page, imageId);
  await ownRow.waitFor({ state: 'detached' });
}

async function showImages(page) {
  log('Public AMIs and AMI Catalog');
  await openPage(
    page,
    `${BASE_URL}/ec2/amis`,
    page.getByRole('heading', { level: 1, name: /Amazon Machine Images/ }),
  );
  await chooseOption(page, /AMI scope/, 'Public images');
  await page.getByRole('link', { name: /^ami-/ }).first().waitFor();
  await page.getByRole('radio').first().check();
  await screenshot(page, 'amis-public');

  await openPage(
    page,
    `${BASE_URL}/ec2/ami-catalog`,
    page.getByRole('heading', { level: 1, name: 'AMI Catalog' }),
  );
  await page.getByText(/All products \(\d+ filtered, \d+ unfiltered\)/).waitFor();
  await screenshot(page, 'ami-catalog');
  await page.getByRole('checkbox', { name: 'All Windows' }).check();
  await page
    .getByRole('button', { name: /^Select / })
    .first()
    .click();
  const launch = page.getByRole('button', { name: 'Launch Instance with AMI' });
  if (await launch.isDisabled()) throw new Error('Launch Instance with AMI stayed disabled');
  await screenshot(page, 'ami-catalog-windows-selected');
}

async function manageSettings(page) {
  log('Settings');
  const before = await api('GET', '/ec2/settings/data-protection');
  encryptionWasEnabled = before.dataProtection.ebsEncryptionByDefault;
  await openPage(
    page,
    `${BASE_URL}/ec2/settings`,
    page.getByRole('heading', { level: 1, name: 'Settings' }),
  );
  await page.getByText('Always encrypt new EBS volumes').waitFor();
  await screenshot(page, 'settings');
  await page.getByRole('button', { name: 'Manage EBS encryption' }).click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Update EBS encryption' }).click();
  await flashText(page, 'Successfully updated EBS encryption.');
  await page.getByText('Enabled', { exact: true }).first().waitFor();
  await screenshot(page, 'settings-encryption-enabled');
  await page.getByRole('button', { name: 'Manage EBS encryption' }).click();
  await page.getByRole('dialog').getByRole('checkbox').uncheck();
  await page.getByRole('button', { name: 'Update EBS encryption' }).click();
  await page.getByText('Disabled', { exact: true }).first().waitFor();
  for (const tab of ['Zones', 'EC2 Serial Console', 'Default credit specification']) {
    await page.getByRole('tab', { name: tab }).click();
    await page.waitForTimeout(SETTLE_MS / 2);
    await screenshot(page, `settings-${tab.toLowerCase().replace(/\W+/g, '-')}`);
  }
}

async function cleanUp() {
  log('Cleaning up');
  const ownImages = await ec2.send(new DescribeImagesCommand({ Owners: ['self'] }));
  const leftoverImages = new Set([
    ...imageIds,
    ...(ownImages.Images ?? [])
      .filter((image) => image.Name?.startsWith(namePrefix))
      .map((image) => image.ImageId),
  ]);
  for (const imageId of leftoverImages) {
    await ec2
      .send(new DeregisterImageCommand({ ImageId: imageId, DeleteAssociatedSnapshots: true }))
      .catch(() => {});
  }
  if (!encryptionWasEnabled) {
    await api('PUT', '/ec2/settings/ebs-encryption', { enabled: false }).catch(() => {});
  }
  const ownSnapshots = await ec2.send(
    new DescribeSnapshotsCommand({
      OwnerIds: ['self'],
      Filters: [{ Name: 'description', Values: [`${namePrefix}*`] }],
    }),
  );
  const leftoverSnapshots = new Set([
    ...snapshotIds,
    ...(ownSnapshots.Snapshots ?? []).map((snapshot) => snapshot.SnapshotId),
  ]);
  for (const snapshotId of leftoverSnapshots) {
    await ec2.send(new DeleteSnapshotCommand({ SnapshotId: snapshotId })).catch(() => {});
  }
  const volumeIds = [];
  if (instanceId) {
    await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] })).catch(() => {});
    await sleep(SETTLE_MS);
    const described = await ec2.send(
      new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: [instanceId] }] }),
    );
    // The emulator leaves the root volume in-use on the terminated instance
    for (const mapping of described.Reservations?.[0]?.Instances?.[0]?.BlockDeviceMappings ?? []) {
      if (mapping.Ebs?.VolumeId) volumeIds.push(mapping.Ebs.VolumeId);
    }
  }
  const named = await ec2.send(
    new DescribeVolumesCommand({ Filters: [{ Name: 'tag:Name', Values: [`${namePrefix}*`] }] }),
  );
  volumeIds.push(...(named.Volumes ?? []).map((volume) => volume.VolumeId));
  for (const id of new Set(volumeIds)) {
    await ec2.send(new DetachVolumeCommand({ VolumeId: id, Force: true })).catch(() => {});
  }
  await sleep(SETTLE_MS);
  for (const id of new Set(volumeIds)) {
    await ec2.send(new DeleteVolumeCommand({ VolumeId: id })).catch(() => {});
  }
}

async function run() {
  await launchInstance();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await createVolume(page);
    await modifyVolume(page);
    await attachVolume(page);
    await createSnapshots(page);
    await copySnapshot(page);
    await createFromSnapshot(page);
    await manageSnapshotSettings(page);
    await copyVolume(page);
    await deleteSnapshots(page);
    await detachAndDeleteVolume(page);
    await manageImages(page);
    await showImages(page);
    await manageSettings(page);
  } catch (error) {
    await screenshot(page, 'failure').catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}

try {
  await run();
} catch (error) {
  problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  // A failed run may come from a dev server reload, so those errors are shown with it
  problems.push(...transientProblems);
} finally {
  await cleanUp();
}

if (problems.length > 0) {
  console.error(`[ec2-ebs-images smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
