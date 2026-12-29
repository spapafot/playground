// Browser smoke test for the Lightsail database pages. Needs the API, the web dev server and the
// emulator. It creates a database in the form (own credentials), opens every tab of its page,
// shows the password, turns public mode on, takes a snapshot and deletes it, stops and starts the
// database, and deletes it from its Delete tab. Everything it makes is deleted again.
// Usage: node scripts/smoke/lightsail-databases.mjs [screenshot directory]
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
const PASSWORD = 'LcSmoke-Pass1';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lightsail-databases');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const databaseName = `lc-ls-db-smoke-${suffix}`;
const snapshotName = `${databaseName}-snap`;
const databasePath = `/lightsail/databases/${encodeURIComponent(databaseName)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lightsail-databases smoke] ${message}`);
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
      '/lightsail/databases',
      '/lightsail/databases/create',
      '/lightsail/databases/lc-ls-db-smoke-warm-up',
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

async function openTab(page, tab, readyLocator) {
  await openPage(page, `${BASE_URL}${databasePath}?tab=${tab}`, readyLocator);
}

async function createDatabaseInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/databases/create`,
    page.getByRole('heading', { name: 'Create a database', level: 1 }),
  );
  await page.getByText('You are creating this database in').waitFor();
  await page.getByRole('heading', { name: /^MySQL / }).waitFor();
  await page.getByRole('button', { name: 'Specify login credentials' }).click();
  await page.getByLabel('Master password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm master password').fill(PASSWORD);
  await page.getByRole('textbox', { name: 'Database name', exact: true }).fill(databaseName);
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create database' }).click();
  await expectFlash(page, `Started creating database ${databaseName}.`);
  const card = page.getByRole('listitem').filter({ hasText: databaseName });
  await card.getByText('Available', { exact: true }).waitFor();
  await screenshot(page, 'databases-list');
  log('Created the database in the form');
}

async function checkConnectTab(page) {
  await openTab(page, 'connect', page.getByRole('heading', { name: 'Connection details' }));
  const { database } = await api('GET', `/lightsail/databases/${encodeURIComponent(databaseName)}`);
  const { address, port, hasUnknownPort } = database.endpoint;
  await page.getByText(`${address}:${port}`, { exact: true }).waitFor();
  await page
    .getByText(
      hasUnknownPort ? 'The port of this database is not known' : 'Connecting from this machine',
    )
    .waitFor();
  await page.getByRole('button', { name: 'Show password' }).click();
  await page.getByText(PASSWORD, { exact: true }).waitFor();
  await screenshot(page, 'connect-tab');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await page.getByText(PASSWORD, { exact: true }).waitFor({ state: 'detached' });
  log('Connect tab shows the endpoint and the password');
}

async function checkNetworkingTab(page) {
  await openTab(page, 'networking', page.getByRole('heading', { name: 'Public mode' }));
  await page.getByRole('checkbox', { name: 'Public mode', checked: false }).click();
  await expectFlash(page, `Public mode of ${databaseName} is on.`);
  await page.getByRole('checkbox', { name: 'Public mode', checked: true }).waitFor();
  await screenshot(page, 'networking-tab');
  log('Public mode turned on');
}

async function checkSnapshotsTab(page) {
  await openTab(page, 'snapshots', page.getByRole('heading', { name: /^Manual snapshots/ }));
  await page.getByRole('button', { name: 'Create snapshot' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create snapshot' });
  await dialog.getByRole('textbox', { name: 'Snapshot name' }).fill(snapshotName);
  await dialog.getByRole('button', { name: 'Create snapshot' }).click();
  await expectFlash(page, `Started creating snapshot ${snapshotName}.`);
  const row = page.getByRole('row').filter({ hasText: snapshotName });
  await row.getByText('Available', { exact: true }).waitFor();
  await screenshot(page, 'snapshots-tab');
  await page.getByRole('radio', { name: `Select ${snapshotName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const deleteDialog = page.getByRole('dialog', { name: `Delete snapshot ${snapshotName}?` });
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted snapshot ${snapshotName}.`);
  await row.waitFor({ state: 'detached' });
  log('Took and deleted a snapshot');
}

async function checkLogsAndTagsTabs(page) {
  await openTab(page, 'logs', page.getByRole('heading', { name: 'Database logs' }));
  await page
    .getByRole('table', { name: 'Log events' })
    .getByText('Database created')
    .first()
    .waitFor();
  await page.getByRole('heading', { name: /^Recent events/ }).waitFor();
  await screenshot(page, 'logs-tab');
  await openTab(page, 'tags', page.getByRole('button', { name: 'Save changes' }));
  await screenshot(page, 'tags-tab');
  log('Logs and Tags tabs render');
}

async function stopAndStart(page) {
  await openTab(page, 'connect', page.getByRole('heading', { name: 'Connection details' }));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expectFlash(page, `Database ${databaseName} is stopping.`);
  await page.getByText('Stopped', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expectFlash(page, `Database ${databaseName} is starting.`);
  await page.getByText('Available', { exact: true }).waitFor();
  log('Stopped and started the database');
}

async function deleteDatabase(page) {
  await openTab(page, 'delete', page.getByRole('button', { name: 'Delete database' }));
  await page.getByRole('button', { name: 'Delete database' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete database ${databaseName}?` });
  await dialog.getByRole('checkbox', { name: /Create a final snapshot/ }).uncheck();
  await screenshot(page, 'delete-dialog');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted database ${databaseName}.`);
  await page.getByRole('link', { name: databaseName }).waitFor({ state: 'detached' });
  log('Deleted the database');
}

async function cleanUp() {
  const encodedName = encodeURIComponent(databaseName);
  await api('DELETE', `/lightsail/databases/${encodedName}`, { skipFinalSnapshot: true }).catch(
    () => {},
  );
  await api('DELETE', `/lightsail/database-snapshots/${encodeURIComponent(snapshotName)}`).catch(
    () => {},
  );
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createDatabaseInForm(page);
    await checkConnectTab(page);
    await checkNetworkingTab(page);
    await checkSnapshotsTab(page);
    await checkLogsAndTagsTabs(page);
    await stopAndStart(page);
    await deleteDatabase(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }
  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[lightsail-databases smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
