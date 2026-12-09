// Browser smoke test for the Amplify apps pages: All apps, Create app, Overview and Deployments.
// Needs the API, the web dev server and the emulator. Steps: a zip deploy through Create with
// "Visit deployed URL", Deploy updates and the Deployments page, an S3 deploy through the
// "Browse S3" picker, and a Git create whose build the emulator fails. Every app and bucket it
// makes is named lc-amp-* and deleted at the end.
// Usage: node scripts/smoke/amplify-apps.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const VIEWPORT = { width: 1440, height: 1000 };
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'amplify-apps');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
const createdAppIds = [];

function log(message) {
  console.log(`[amplify-apps smoke] ${message}`);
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
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return response.status === 204 || !response.ok ? null : response.json();
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

function watchForProblems(page) {
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.text().startsWith('Failed to load resource')) return;
    recordProblem(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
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
      '/amplify/apps',
      '/amplify/create/add-repo',
      '/amplify/create/manual-deploy/configure',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

const SITE_TEXT = 'Hello from lc-amp';
const SITE_HTML = `<!doctype html><title>lc-amp</title><h1>${SITE_TEXT}</h1>`;
const GIT_REPOSITORY = 'https://github.com/aws-samples/amplify-vite-react-template';

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A zip of the given files without compression (method 0), enough for a manual deployment. */
function makeZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.from(text);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    localParts.push(local, nameBytes, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

const SITE_ZIP = {
  name: 'site.zip',
  mimeType: 'application/zip',
  buffer: makeZip({ 'index.html': SITE_HTML }),
};
const bucketName = `lc-amp-smoke-${suffix}`;
let isBucketCreated = false;

function appIdFromUrl(url) {
  const match = /\/amplify\/apps\/([^/]+)\/overview/.exec(url);
  if (!match) throw new Error(`Not on an app overview: ${url}`);
  createdAppIds.push(match[1]);
  return match[1];
}

async function startManualCreate(page, appName) {
  await openPage(
    page,
    `${BASE_URL}/amplify/create/add-repo`,
    page.getByRole('heading', { name: 'Start building with Amplify' }),
  );
  await page.getByRole('radio', { name: 'Deploy without Git' }).check({ force: true });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Start a manual deployment' }).waitFor();
  await page.getByRole('textbox', { name: 'App name' }).fill(appName);
}

async function waitForBranchStatus(page, text) {
  await page.getByRole('group', { name: 'View branch' }).getByText(text, { exact: true }).waitFor();
}

/** Create > Deploy without Git > drag and drop, then the overview and the hosted site. */
async function checkZipDeploy(page) {
  const appName = `lc-amp-zip-${suffix}`;
  await startManualCreate(page, appName);
  await page.getByTestId('zip-file-input').setInputFiles(SITE_ZIP);
  await page.getByText('Uploaded').waitFor();
  await screenshot(page, 'manual-deploy-uploaded-zip');
  await page.getByRole('button', { name: 'Save and deploy' }).click();
  await page.getByRole('heading', { level: 1, name: appName }).waitFor();
  const appId = appIdFromUrl(page.url());
  await waitForBranchStatus(page, 'Deployed');
  await screenshot(page, 'overview-deployed');
  log('Zip deploy through Create reaches Deployed');

  const [site] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: /Visit deployed URL/ }).click(),
  ]);
  await site.getByText(SITE_TEXT).waitFor();
  if (!new URL(site.url()).hostname.endsWith(`${appId.toLowerCase()}.localhost`)) {
    problems.push(`Visit deployed URL opened ${site.url()}`);
  }
  await site.screenshot({ path: path.join(screenshotDirectory, 'site.png') });
  await site.close();
  log('Visit deployed URL opens the *.localhost site');
  return appId;
}

/** Deploy updates on the branch card, then the Deployments page with two deployments. */
async function checkDeployUpdates(page, appId) {
  await page
    .getByRole('group', { name: 'View branch' })
    .getByRole('button', { name: 'Deploy updates' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Deploy updates' });
  await dialog.getByTestId('zip-file-input').setInputFiles(SITE_ZIP);
  await dialog.getByRole('button', { name: 'Save and deploy' }).click();
  await page.waitForURL(`**/amplify/apps/${appId}/branches/staging/deployments`);
  await page.getByTestId('deployment-title').filter({ hasText: 'Deployment 2' }).waitFor();
  await page.getByTestId('deployment-status').getByText('Deployed').waitFor();
  await page.getByText('DEPLOY SUCCEED').waitFor();
  await page.getByLabel('Deployments count 2').waitFor();
  await screenshot(page, 'deployments');
  log('Deploy updates adds Deployment 2 with its log');
}

async function createSiteBucket() {
  const created = await fetch(`${API_URL}/s3/buckets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: bucketName }),
  });
  if (!created.ok) throw new Error(`Creating ${bucketName} failed: ${created.status}`);
  isBucketCreated = true;
  const key = encodeURIComponent('site/index.html');
  const uploaded = await fetch(`${API_URL}/s3/buckets/${bucketName}/object?key=${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/html' },
    body: SITE_HTML,
  });
  if (!uploaded.ok) throw new Error(`Uploading site/index.html failed: ${uploaded.status}`);
}

/** Create > Deploy without Git > Amazon S3 with the "Browse S3" picker. */
async function checkS3Deploy(page) {
  await createSiteBucket();
  const appName = `lc-amp-s3-${suffix}`;
  await startManualCreate(page, appName);
  await page.getByRole('radio', { name: 'Amazon S3' }).check({ force: true });
  await page.getByRole('button', { name: 'Browse S3' }).click();
  const dialog = page.getByRole('dialog', { name: 'Choose the S3 location of objects to host' });
  await dialog.getByRole('button', { name: bucketName }).click();
  await dialog.getByRole('radio', { name: 'Select site/' }).check({ force: true });
  await screenshot(page, 's3-picker');
  await dialog.getByRole('button', { name: 'Choose prefix' }).click();
  const uri = await page.getByRole('textbox', { name: 'Enter S3 Source URI' }).inputValue();
  if (uri !== `s3://${bucketName}/site/`) problems.push(`S3 picker filled ${uri}`);
  await page.getByRole('button', { name: 'Save and deploy' }).click();
  await page.getByRole('heading', { level: 1, name: appName }).waitFor();
  appIdFromUrl(page.url());
  await waitForBranchStatus(page, 'Deployed');
  log('S3 deploy through the picker reaches Deployed');
}

/** Create with a Git repository: the emulator fails the build, and the pages say so. */
async function checkGitCreate(page) {
  const appName = `lc-amp-git-${suffix}`;
  await openPage(
    page,
    `${BASE_URL}/amplify/create/add-repo`,
    page.getByRole('heading', { name: 'Start building with Amplify' }),
  );
  await page.getByRole('radio', { name: 'GitHub' }).check({ force: true });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox', { name: /Repository URL/ }).fill(GIT_REPOSITORY);
  await page.getByRole('textbox', { name: /Select branch/ }).fill('main');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'App settings' }).waitFor();
  await page.getByRole('textbox', { name: 'App name' }).fill(appName);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Review' }).waitFor();
  await screenshot(page, 'git-review');
  await page.getByRole('button', { name: 'Save and deploy' }).click();
  await page.getByRole('heading', { level: 1, name: appName }).waitFor();
  appIdFromUrl(page.url());
  await waitForBranchStatus(page, 'Failed');
  await page.getByRole('group', { name: 'View branch' }).click();
  await page.getByText('Deployment failed').waitFor();
  await page.getByText(/no build environment/).waitFor();
  await screenshot(page, 'git-build-failed');
  log('Git create ends with the build failure shown');
}

async function checkAllAppsOpens(page) {
  await openPage(page, `${BASE_URL}/amplify/apps`, page.locator('body'));
  await page.waitForFunction(() => globalThis.document.title.startsWith('All Apps | Amplify'));
  await screenshot(page, 'all-apps');
  log('All apps opens');
}

async function runSteps(page) {
  const appId = await checkZipDeploy(page);
  await checkDeployUpdates(page, appId);
  await checkS3Deploy(page);
  await checkGitCreate(page);
}

async function cleanUp() {
  const listed = await api('GET', '/amplify/apps');
  const appIds = new Set(createdAppIds);
  for (const app of listed?.apps ?? []) {
    if (app.name.startsWith('lc-amp-') && app.name.endsWith(suffix)) appIds.add(app.appId);
  }
  for (const appId of appIds) {
    await api('DELETE', `/amplify/apps/${appId}`).catch(() => {});
  }
  if (isBucketCreated) {
    await api('POST', `/s3/buckets/${bucketName}/empty`).catch(() => {});
    await api('DELETE', `/s3/buckets/${bucketName}`).catch(() => {});
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: VIEWPORT });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await checkAllAppsOpens(page);
    await runSteps(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[amplify-apps smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
