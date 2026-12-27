// Browser smoke test for the Lightsail storage area. Needs the API, the web dev server and the
// emulator. It creates a bucket in the form, uploads and downloads an object, creates and deletes
// an access key, makes the bucket public, turns on versioning, opens Metrics, saves access
// logging and CORS rules and force-deletes the bucket; then it creates a disk in the form, attaches it to a stopped test instance and
// detaches it, turns on automatic snapshots and keeps one, takes a snapshot, creates a disk from
// it and deletes everything. Whatever it makes is deleted again through the API, also when a step
// fails.
// Usage: node scripts/smoke/lightsail-storage.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const POLL_INTERVAL_MS = 300;
const STATE_TIMEOUT_MS = 15_000;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const OBJECT_CONTENT = 'hello from the Playground storage smoke test';

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lightsail-storage');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const bucketName = `lc-ls-st-smoke-${suffix}`;
const instanceName = `lc-ls-st-inst-${suffix}`;
const diskName = `lc-ls-st-disk-${suffix}`;
const snapshotName = `lc-ls-st-snap-${suffix}`;
const copyName = `lc-ls-st-copy-${suffix}`;
const keptName = `lc-ls-st-kept-${suffix}`;
const diskPath = `/lightsail/storage/disks/${encodeURIComponent(diskName)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lightsail-storage smoke] ${message}`);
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
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
}

async function waitForInstanceState(state) {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const body = await api('GET', `/lightsail/instances/${encodeURIComponent(instanceName)}`);
    if (body?.instance.state === state) return;
    if (Date.now() > deadline) throw new Error(`${instanceName} did not reach ${state}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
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
      '/lightsail/storage',
      '/lightsail/storage/buckets/create',
      '/lightsail/storage/disks/create',
      '/lightsail/storage/buckets/lc-ls-st-warm-up?tab=metrics',
      '/lightsail/storage/disks/lc-ls-st-warm-up',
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

async function createBucketInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/storage/buckets/create`,
    page.getByRole('heading', { level: 1, name: 'Create a new bucket' }),
  );
  await page.getByText('You are creating this bucket in Virginia, all zones (us-east-1)').waitFor();
  await page.getByRole('radio', { name: /^5 GB/ }).click();
  const nameInput = page.getByRole('textbox', { name: 'Bucket name' });
  await nameInput.fill(bucketName);
  await page.getByText(`${EMULATOR_ENDPOINT}/${bucketName}`).waitFor();
  await page.getByText('Your bucket will cost').waitFor();
  await screenshot(page, 'create-bucket-form');
  await page.getByRole('button', { name: 'Create bucket' }).click();
  await expectFlash(page, `Created the bucket ${bucketName}.`);
  await page.getByRole('heading', { level: 1, name: bucketName }).waitFor();
  log('Created the bucket in the form');
}

async function uploadAndDownload(page) {
  await page.getByRole('table', { name: 'Objects' }).waitFor();
  await page.getByRole('button', { name: 'Upload', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Upload files' });
  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'hello.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(OBJECT_CONTENT),
  });
  await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
  await expectFlash(page, `Uploaded 1 file to ${bucketName}.`);
  await page.getByRole('cell', { name: 'hello.txt' }).waitFor();
  await screenshot(page, 'objects-tab');

  await page.getByRole('checkbox', { name: 'Select hello.txt' }).check();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download' }).click();
  const download = await downloadPromise;
  if (download.suggestedFilename() !== 'hello.txt') {
    problems.push(`the object downloaded as ${download.suggestedFilename()}`);
  }
  const content = readFileSync(await download.path(), 'utf8');
  if (content !== OBJECT_CONTENT) problems.push(`the download held "${content}"`);
  log('Uploaded and downloaded an object');
}

async function checkPermissions(page) {
  await openTab(page, 'Permissions', page.getByRole('heading', { name: /Access keys/ }));
  const createResponse = page.waitForResponse(
    (response) => response.url().endsWith('/access-keys') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Create access key' }).click();
  const { accessKey } = await (await createResponse).json();
  const keyDialog = page.getByRole('dialog', { name: 'Access key created' });
  await keyDialog.getByText(accessKey.secretAccessKey, { exact: true }).waitFor();
  await screenshot(page, 'access-key-created');
  await keyDialog.getByRole('button', { name: 'Close', exact: true }).click();
  await keyDialog.waitFor({ state: 'detached' });
  if ((await page.getByText(accessKey.secretAccessKey).count()) > 0) {
    problems.push('the access key secret is still shown after its dialog closed');
  }
  const accessKeyRadio = page.getByRole('radio', { name: /^Select EMULATORAK/ });
  await accessKeyRadio.first().check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const deleteDialog = page.getByRole('dialog', { name: /^Delete EMULATORAK/ });
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Deleted the access key');
  log('Created an access key, saw its secret once and deleted it');

  await page.getByRole('radio', { name: /All objects are public/ }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Saved the access permissions of ${bucketName}.`);
  await page.getByText('Public (read-only)').first().waitFor();
  await screenshot(page, 'permissions-tab');
  log('Made the bucket public');
}

async function checkVersioningAndMetrics(page) {
  await openTab(page, 'Versioning', page.getByRole('heading', { name: 'Object versioning' }));
  await page.getByRole('checkbox', { name: 'Object versioning is off' }).click();
  await expectFlash(page, `Turned on object versioning for ${bucketName}.`);
  await page.getByRole('checkbox', { name: 'Object versioning is on' }).waitFor();
  log('Turned on object versioning');

  await openTab(page, 'Metrics', page.getByRole('region', { name: 'Bucket size' }));
  await page.getByRole('region', { name: 'Number of objects' }).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  await screenshot(page, 'metrics-tab');
  log('Opened the Metrics tab');
}

async function saveLoggingAndCors(page) {
  await openTab(page, 'Access logging', page.getByRole('heading', { name: 'Access logging' }));
  await page.getByRole('checkbox', { name: 'Access logging is off' }).click();
  await page.getByRole('button', { name: /^Destination bucket/ }).click();
  await page.getByRole('option', { name: bucketName }).click();
  await page.getByText(/Writing the logs to the bucket itself/).waitFor();
  await page.getByRole('textbox', { name: /^Log file prefix/ }).fill('logs/');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Saved the access logging of ${bucketName}.`);
  await screenshot(page, 'access-logging-tab');

  await openTab(page, 'Permissions', page.getByRole('heading', { name: /CORS/ }));
  const rule = { allowedMethods: ['GET'], allowedOrigins: ['*'] };
  await page.locator('.ace_editor').click();
  await page.keyboard.press('Control+A');
  // Typing key by key races ace's live autocompletion, which swallows some keys
  await page.keyboard.insertText(JSON.stringify({ rules: [rule] }));
  await page.getByRole('button', { name: 'Save CORS rules' }).click();
  await expectFlash(page, `Saved the CORS rules of ${bucketName}.`);
  await screenshot(page, 'cors-rules');
  log('Saved the access logging and the CORS rules');
}

async function deleteBucket(page) {
  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete bucket' }));
  await page.getByRole('button', { name: 'Delete bucket' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete bucket ${bucketName}?` });
  await dialog.getByRole('checkbox', { name: /Force delete/ }).check();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the bucket ${bucketName}.`);
  await page.getByRole('searchbox', { name: 'Filter by name, location, tag, or type' }).waitFor();
  await page.getByRole('link', { name: bucketName }).waitFor({ state: 'detached' });
  log('Force-deleted the bucket');
}

async function createStoppedInstance() {
  await api('POST', '/lightsail/instances', {
    instanceNames: [instanceName],
    availabilityZone: 'us-east-1a',
    blueprintId: 'ubuntu_24_04',
    bundleId: 'nano_3_0',
  });
  await waitForInstanceState('running');
  await api('POST', `/lightsail/instances/${encodeURIComponent(instanceName)}/stop`);
  await waitForInstanceState('stopped');
  log('Created a stopped test instance through the API');
}

async function createDiskInForm(page, url, name) {
  await openPage(
    page,
    url,
    page.getByRole('heading', { level: 1, name: 'Create an additional storage disk' }),
  );
  await page.getByText('You are creating this disk in Virginia, Zone A (us-east-1a)').waitFor();
  await page.getByRole('textbox', { name: 'Disk name' }).fill(name);
  await page
    .getByText(/Your estimated cost for this \d+ GB disk will be [\d.]+ USD per month\./)
    .waitFor();
  await screenshot(page, `create-disk-${name === diskName ? 'form' : 'from-snapshot'}`);
  await page.getByRole('button', { name: 'Create disk' }).click();
  await expectFlash(page, `Created the disk ${name}.`);
  await page.getByRole('link', { name }).waitFor();
}

async function attachAndDetach(page) {
  await openPage(
    page,
    `${BASE_URL}${diskPath}`,
    page.getByRole('heading', { level: 1, name: diskName }),
  );
  await page.getByText('Available', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: /Choose an instance in us-east-1a/ }).click();
  await page.getByRole('option', { name: new RegExp(instanceName) }).click();
  await page.getByRole('button', { name: 'Attach', exact: true }).click();
  await expectFlash(page, `Attached ${diskName} to ${instanceName} at /dev/xvdf.`);
  await page.getByRole('heading', { name: 'Attached instance' }).waitFor();
  await screenshot(page, 'disk-attached');
  await page.getByRole('button', { name: 'Detach', exact: true }).click();
  await expectFlash(page, `Detaching ${diskName} from ${instanceName}.`);
  await page.getByRole('heading', { name: 'Attach to an instance' }).waitFor();
  log('Attached the disk to the stopped instance and detached it');
}

async function keepAutomaticSnapshot(page) {
  const manualTable = page.getByRole('table', { name: 'Disk snapshots' });
  await openTab(page, 'Snapshots', manualTable);
  await page.getByText('Automatic snapshots are off').click();
  await expectFlash(page, `Automatic snapshots of ${diskName} run daily at 06:00 UTC.`);
  // The emulator takes the first one as soon as they are on
  const history = page.getByRole('table', { name: 'Automatic snapshot history' });
  await history.getByText('Success').waitFor();
  await history.getByRole('radio').check();
  await screenshot(page, 'disk-automatic-snapshots');
  await page.getByRole('button', { name: 'Keep snapshot', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Keep snapshot' });
  await dialog.getByRole('textbox', { name: 'Snapshot name' }).fill(keptName);
  await dialog.getByRole('button', { name: 'Keep snapshot', exact: true }).click();
  await expectFlash(page, `Creating the snapshot ${keptName}.`);
  await manualTable.getByText('Completed').waitFor();
  await deleteManualSnapshot(page, keptName);
  log('Turned on automatic snapshots, kept the first one and deleted the copy');
}

async function deleteManualSnapshot(page, name) {
  await page.getByRole('radio', { name: `Select ${name}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${name}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the snapshot ${name}.`);
  await page.getByRole('radio', { name: `Select ${name}` }).waitFor({ state: 'detached' });
}

async function snapshotAndCopy(page) {
  await openTab(page, 'Snapshots', page.getByRole('table', { name: 'Disk snapshots' }));
  await page.getByRole('button', { name: 'Create snapshot' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create snapshot' });
  await dialog.getByRole('textbox', { name: 'Snapshot name' }).fill(snapshotName);
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Creating the snapshot ${snapshotName}.`);
  await page.getByRole('cell', { name: 'Completed' }).waitFor();
  await screenshot(page, 'disk-snapshots');
  await page.getByRole('radio', { name: `Select ${snapshotName}` }).check();
  await page.getByRole('button', { name: 'Create new disk' }).click();
  await page.getByRole('heading', { name: 'Disk snapshot' }).waitFor();
  await createDiskInForm(page, page.url(), copyName);
  log('Took a snapshot and created a disk from it');
}

async function deleteDiskInPage(page, name) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/storage/disks/${encodeURIComponent(name)}?tab=delete`,
    page.getByRole('button', { name: 'Delete disk' }),
  );
  await page.getByRole('button', { name: 'Delete disk' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete disk ${name}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the disk ${name}.`);
}

async function deleteEverything(page) {
  await openPage(
    page,
    `${BASE_URL}${diskPath}?tab=snapshots`,
    page.getByRole('radio', { name: `Select ${snapshotName}` }),
  );
  await deleteManualSnapshot(page, snapshotName);
  await deleteDiskInPage(page, copyName);
  await deleteDiskInPage(page, diskName);
  await page.getByRole('link', { name: diskName }).waitFor({ state: 'detached' });
  await screenshot(page, 'storage-after-cleanup');
  log('Deleted the snapshot and both disks in the pages');
}

async function cleanUp() {
  const steps = [
    () => api('DELETE', `/lightsail/buckets/${encodeURIComponent(bucketName)}?forceDelete=true`),
    () => api('DELETE', `/lightsail/instances/${encodeURIComponent(instanceName)}`),
    () => api('DELETE', `/lightsail/disk-snapshots/${encodeURIComponent(snapshotName)}`),
    () => api('DELETE', `/lightsail/disk-snapshots/${encodeURIComponent(keptName)}`),
    () => api('DELETE', `/lightsail/disks/${encodeURIComponent(copyName)}`),
    () => api('DELETE', `/lightsail/disks/${encodeURIComponent(diskName)}?forceDeleteAddOns=true`),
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
    await createBucketInForm(page);
    await uploadAndDownload(page);
    await checkPermissions(page);
    await checkVersioningAndMetrics(page);
    await saveLoggingAndCors(page);
    await deleteBucket(page);
    await createStoppedInstance();
    await createDiskInForm(page, `${BASE_URL}/lightsail/storage/disks/create`, diskName);
    await screenshot(page, 'storage-page');
    await attachAndDetach(page);
    await keepAutomaticSnapshot(page);
    await snapshotAndCopy(page);
    await deleteEverything(page);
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
      `[lightsail-storage smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
