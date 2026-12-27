// Browser smoke test for the Amplify app settings: Hosting, Monitoring and App settings pages.
// Needs the API, the web dev server and the emulator. Steps: a 301 rule on Manage redirects,
// Edit custom headers, a branch password that makes the site answer 401 with a Basic challenge,
// Add firewall with a blocked country, then the same protection turned off and the firewall removed,
// Create alarm with a new SNS topic and its deletion, and Delete app with its toast on All apps.
// Every app it makes is named lc-amp-* and deleted at the end, with the alarms and topics it made.
// Usage: node scripts/smoke/amplify-hosting.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import { mkdirSync } from 'node:fs';
import http from 'node:http';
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
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'amplify-hosting');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
const createdAppIds = [];
const createdAlarms = [];

function log(message) {
  console.log(`[amplify-hosting smoke] ${message}`);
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
    for (const warmUpPath of ['/amplify/apps']) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

/** An app for the test, made through the API and deleted by cleanUp. */
async function createTestApp(label) {
  const created = await api('POST', '/amplify/apps', { name: `lc-amp-${label}-${suffix}` });
  if (!created) throw new Error('POST /amplify/apps failed');
  createdAppIds.push(created.app.appId);
  const branch = await api('POST', `/amplify/apps/${created.app.appId}/branches`, {
    branchName: 'main',
    stage: 'PRODUCTION',
  });
  if (!branch?.branch.siteUrl) throw new Error('POST /branches gave no site URL');
  return { app: created.app, siteUrl: branch.branch.siteUrl };
}

/**
 * A GET to a branch site. Sites live on *.localhost host names, which Node does not resolve, so
 * the request goes to loopback with the site's Host header.
 */
function siteRequest(siteUrl, sitePath, headers = {}) {
  const url = new URL(sitePath, siteUrl);
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: '127.0.0.1',
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers: { Host: url.host, ...headers },
      },
      (response) => {
        response.resume();
        response.on('end', () =>
          resolve({ status: response.statusCode, headers: response.headers }),
        );
      },
    );
    request.on('error', reject);
    request.end();
  });
}

async function expectToast(page, message) {
  await page.getByText(message, { exact: true }).waitFor();
}

async function checkAllAppsOpens(page) {
  await openPage(page, `${BASE_URL}/amplify/apps`, page.locator('body'));
  await page.waitForFunction(() => globalThis.document.title.startsWith('All Apps | Amplify'));
  await screenshot(page, 'all-apps');
  log('All apps opens');
}

/** Manage redirects: a 301 rule saved from the JSON editor, then followed by the site. */
async function editRewriteRule(page, appId, siteUrl) {
  const rules = [{ source: '/lc-amp-old', target: '/lc-amp-new', status: '301' }];
  await openPage(
    page,
    `${BASE_URL}/amplify/apps/${appId}/redirects/edit`,
    page.getByRole('textbox', { name: 'Rewrites and redirects JSON' }),
  );
  await page
    .getByRole('textbox', { name: 'Rewrites and redirects JSON' })
    .fill(JSON.stringify(rules, null, 2));
  await screenshot(page, 'manage-redirects');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectToast(page, 'Successfully updated rewrites and redirects.');
  await page.getByRole('cell', { name: '301 (Redirect - Permanent)' }).waitFor();
  await screenshot(page, 'rewrites-and-redirects');
  const response = await siteRequest(siteUrl, '/lc-amp-old');
  if (response.status !== 301 || !String(response.headers.location).endsWith('/lc-amp-new')) {
    problems.push(`/lc-amp-old answered ${response.status} to ${response.headers.location}`);
  }
  log('A 301 rule saved on Manage redirects redirects on the site');
}

/**
 * Edit custom headers in the dialog; the read-only customHttp.yml shows the new header. The site
 * sends custom headers only with a served file, and this app has no deployment.
 */
async function editCustomHeaders(page, appId) {
  const yaml = [
    'customHeaders:',
    "  - pattern: '**'",
    '    headers:',
    '      - key: X-Lc-Amp-Smoke',
    "        value: 'yes'",
  ].join('\n');
  await openPage(
    page,
    `${BASE_URL}/amplify/apps/${appId}/headers`,
    page.getByRole('button', { name: 'Edit custom headers' }),
  );
  await page.getByRole('button', { name: 'Edit custom headers' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit custom headers' });
  await dialog.getByRole('textbox', { name: 'Edit customHttp.yml' }).fill(yaml);
  await screenshot(page, 'edit-custom-headers');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectToast(page, 'Successfully updated custom headers.');
  await page.getByRole('textbox', { name: 'customHttp.yml' }).getByText('X-Lc-Amp-Smoke').waitFor();
  await screenshot(page, 'custom-headers');
  log('Edit custom headers saves customHttp.yml');
}

/** Manage access control: a password on the branch makes its site ask for Basic credentials. */
async function protectBranch(page, appId, siteUrl) {
  await openPage(
    page,
    `${BASE_URL}/amplify/apps/${appId}/access/edit`,
    page.getByRole('group', { name: 'main' }),
  );
  const row = page.getByRole('group', { name: 'main' });
  await row.getByLabel('Access settings').selectOption('Restricted - password required');
  await row.getByLabel('Username').fill('lc-amp-user');
  await row.getByLabel('Password', { exact: true }).fill('lc-amp-password');
  await screenshot(page, 'manage-access-control');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectToast(page, 'Successfully updated access control.');
  await page.getByRole('cell', { name: 'Restricted - password required' }).waitFor();
  await screenshot(page, 'access-control');

  const anonymous = await siteRequest(siteUrl, '/');
  if (anonymous.status !== 401 || !/^Basic /.test(anonymous.headers['www-authenticate'] ?? '')) {
    problems.push(
      `The protected site answered ${anonymous.status} with ` +
        `WWW-Authenticate ${anonymous.headers['www-authenticate']}`,
    );
  }
  const token = Buffer.from('lc-amp-user:lc-amp-password').toString('base64');
  const signedIn = await siteRequest(siteUrl, '/', { Authorization: `Basic ${token}` });
  if (signedIn.status === 401) problems.push('The site refused the branch credentials');
  log('A branch password makes the site answer 401 with a Basic challenge');
}

/** Create alarm with a new SNS topic, then delete the alarm from the list. */
async function addAndEditFirewall(page, appId) {
  await openPage(
    page,
    `${BASE_URL}/amplify/apps/${appId}/firewall/add`,
    page.getByRole('heading', { name: 'Add firewall', level: 1 }),
  );
  const countrySwitch = page.getByRole('switch', { name: 'Enable country protection' });
  // The input itself is hidden under its track
  await countrySwitch.check({ force: true });
  await page.getByRole('combobox', { name: 'Countries' }).fill('Germany');
  await page.getByRole('option', { name: 'Germany (DE)' }).click();
  await screenshot(page, 'add-firewall');
  await page.getByRole('button', { name: 'Add firewall' }).click();
  await expectToast(page, 'Successfully added firewall.');
  await page.getByText('Enabled - Block Germany').waitFor();
  await screenshot(page, 'firewall');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { name: 'Edit firewall', level: 1 }).waitFor();
  await countrySwitch.uncheck({ force: true });
  await page.getByRole('button', { name: 'Save' }).click();
  await expectToast(page, 'Successfully updated firewall.');
  await page.getByText('Enabled - Block Germany').waitFor({ state: 'detached' });
  log('The firewall blocked a country, and its protection was turned off again');

  await page.getByRole('button', { name: 'Remove firewall' }).click();
  const dialog = page.getByRole('dialog', { name: 'Remove firewall?' });
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await expectToast(page, 'Successfully removed firewall.');
  await page.getByText('Not enabled', { exact: true }).waitFor();
  log('Remove firewall took it away');
}

async function createAndDeleteAlarm(page, appId) {
  const alarmName = `lc-amp-alarm-${suffix}`;
  createdAlarms.push({ appId, alarmName });
  await openPage(
    page,
    `${BASE_URL}/amplify/apps/${appId}/alarms`,
    page.getByRole('button', { name: 'Create alarm' }),
  );
  await page.getByRole('button', { name: 'Create alarm' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create alarm' });
  await dialog.getByLabel('Name of alarm').fill(alarmName);
  await dialog
    .getByRole('textbox', { name: 'Alarm notification email 1' })
    .fill('lc-amp@example.com');
  await screenshot(page, 'create-alarm');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expectToast(page, `Successfully created ${alarmName}.`);
  const row = page.getByRole('row', { name: new RegExp(alarmName) });
  await row.waitFor();
  await screenshot(page, 'alarms');

  await row.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete alarms?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expectToast(page, 'Successfully deleted 1 alarm(s).');
  await row.waitFor({ state: 'detached' });
  log('Create alarm with a new topic, then Delete');
}

/** Delete app on General settings: the toast stays on All apps. */
async function deleteApp(page, app) {
  await openPage(
    page,
    `${BASE_URL}/amplify/apps/${app.appId}/general`,
    page.getByRole('region', { name: 'Delete app' }),
  );
  await page.waitForFunction(() =>
    globalThis.document.title.startsWith('General Settings | Amplify'),
  );
  await screenshot(page, 'general-settings');
  await page
    .getByRole('region', { name: 'Delete app' })
    .getByRole('button', { name: 'Delete app' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Delete this app?' });
  await dialog.getByRole('textbox').fill('delete');
  await screenshot(page, 'delete-app');
  await dialog.getByRole('button', { name: 'Delete app' }).click();
  await page.waitForURL(`${BASE_URL}/amplify/apps`);
  await dialog.waitFor({ state: 'detached' });
  await expectToast(
    page,
    `Successfully deleted ${app.name}. Backend resources for all branches successfully queued ` +
      'for deletion.',
  );
  await screenshot(page, 'deleted-app-toast');
  const remaining = await api('GET', '/amplify/apps');
  if (remaining?.apps.some((candidate) => candidate.appId === app.appId)) {
    problems.push(`${app.name} is still listed after Delete app`);
  }
  log('Delete app shows the toast on All apps');
}

async function runSteps(page) {
  const { app, siteUrl } = await createTestApp('hosting');
  await editRewriteRule(page, app.appId, siteUrl);
  await editCustomHeaders(page, app.appId);
  await protectBranch(page, app.appId, siteUrl);
  await addAndEditFirewall(page, app.appId);
  await createAndDeleteAlarm(page, app.appId);
  await deleteApp(page, app);
}

async function cleanUp() {
  for (const { appId, alarmName } of createdAlarms) {
    await api('DELETE', `/amplify/apps/${appId}/alarms`, { alarmNames: [alarmName] }).catch(
      () => {},
    );
  }
  // Deleting an app keeps its alarm topics, as in AWS; the topics named for this run go here
  const topics = (await api('GET', '/sns/topics').catch(() => null))?.topics ?? [];
  for (const topic of topics) {
    if (createdAlarms.some(({ alarmName }) => topic.name.endsWith(`-alarm-${alarmName}`))) {
      await api('DELETE', `/sns/topics/${encodeURIComponent(topic.arn)}`).catch(() => {});
    }
  }
  for (const appId of createdAppIds) {
    await api('DELETE', `/amplify/apps/${appId}`).catch(() => {});
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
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
      `[amplify-hosting smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
