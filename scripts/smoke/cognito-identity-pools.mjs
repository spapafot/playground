// Browser smoke test for Cognito identity pools: the create wizard (guest and authenticated access,
// a new and an existing role, a user pool with role rules, a skipped provider), the pool's tabs,
// role settings and attributes of a provider, a second provider, guest access, properties, tags,
// the identity browser and the deletes. Needs the API, the web dev
// server and the emulator running. Everything it creates is deleted at the end.
// Usage: node scripts/smoke/cognito-identity-pools.mjs [screenshot directory]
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
const POOL_ID_IN_URL = /\/cognito\/identity-pools\/([^/?]+)$/;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cognito-identity-pools');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const poolName = `lc-cog-idp-smoke-${suffix}`;
const newPoolName = `${poolName}-renamed`;
const authenticatedRole = `lc-cog-idp-smoke-user-${suffix}`;
const guestRole = `lc-cog-idp-smoke-guest-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let poolId = '';
let userPoolId = '';

function log(message) {
  console.log(`[cognito-identity-pools smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function apiJson(apiPath, init) {
  const response = await fetch(`${API_URL}${apiPath}`, init);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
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
    const method = response.request().method();
    if (!url.includes('/api/') || response.status() < 400) return;
    recordProblem(`API ${method} ${url} -> ${response.status()}`);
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
    for (const warmUpPath of ['/cognito/identity-pools', '/cognito/identity-pools/create']) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

function poolPath(suffixPath = '') {
  return `/cognito/identity-pools/${encodeURIComponent(poolId)}${suffixPath}`;
}

async function goNext(page, heading) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: heading }).waitFor();
}

async function choose(page, button, option) {
  await button.click();
  await page.getByRole('option', { name: option }).first().click();
}

/** A user pool with one app client, for the wizard to find. */
async function createUserPool() {
  const { userPool } = await apiJson('/cognito/user-pools/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationType: 'spa',
      applicationName: `lc-cog-idp-smoke-app-${suffix}`,
      signInIdentifiers: ['email'],
      selfRegistration: true,
      requiredAttributes: [],
    }),
  });
  userPoolId = userPool.id;
  const { appClients } = await apiJson(`/cognito/user-pools/${userPoolId}/app-clients`);
  return appClients[0].clientId;
}

async function runWizard(page, clientId) {
  log('Create identity pool');
  await openPage(
    page,
    `${BASE_URL}/cognito/identity-pools`,
    page.getByRole('heading', { level: 1, name: /Identity pools/ }),
  );
  await page.getByRole('button', { name: 'Create identity pool' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Configure identity pool trust' }).waitFor();
  await expectTitle(page, 'Create identity pool | Cognito');
  await page.getByRole('checkbox', { name: 'Guest access' }).check();
  await page.getByRole('checkbox', { name: 'Amazon Cognito user pool' }).check();
  await page.getByRole('checkbox', { name: 'Google' }).check();
  await screenshot(page, 'wizard-trust');

  await goNext(page, 'Configure permissions');
  await page.getByRole('textbox', { name: 'Role name' }).nth(0).fill(authenticatedRole);
  await page.getByRole('textbox', { name: 'Role name' }).nth(1).fill(guestRole);
  await page
    .getByRole('button', { name: /^View policy document/ })
    .first()
    .click();
  await screenshot(page, 'wizard-permissions');

  await goNext(page, 'Connect identity providers');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('User pool ID is required').waitFor();
  await screenshot(page, 'wizard-providers-errors');
  await page.getByRole('button', { name: 'Skip for now: Google' }).click();
  await page.getByRole('combobox', { name: 'User pool ID' }).click();
  await page.getByRole('option', { name: new RegExp(userPoolId) }).click();
  await page.getByRole('combobox', { name: 'App client ID' }).click();
  await page.getByRole('option', { name: new RegExp(clientId) }).click();
  await page
    .getByRole('radio', { name: 'Choose role with preferred_role claim in tokens' })
    .check();
  await page.getByRole('radio', { name: 'Deny request' }).check();
  await page.getByRole('radio', { name: 'Use default mappings' }).check();
  await screenshot(page, 'wizard-providers');

  await goNext(page, 'Configure properties');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(poolName);
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('stage');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'wizard-properties');

  await goNext(page, 'Review and create');
  await page.getByRole('heading', { name: 'Google - skipped' }).waitFor();
  await screenshot(page, 'wizard-review');
  await page.getByRole('button', { name: 'Create identity pool' }).click();
  await expectFlash(page, `Identity pool ${poolName} created.`);
  await page.waitForURL(POOL_ID_IN_URL);
  poolId = decodeURIComponent(POOL_ID_IN_URL.exec(page.url())?.[1] ?? '');
  await page.getByRole('heading', { level: 1, name: poolName }).waitFor();
  await screenshot(page, 'pool-user-access');
  const { identityPool } = await apiJson(poolPath());
  const [provider] = identityPool.providers;
  if (provider.roleMapping?.type !== 'Token' || provider.claimMapping.mode !== 'default') {
    throw new Error(`Unexpected provider: ${JSON.stringify(provider)}`);
  }
  log(`Created ${poolId}`);
}

async function editProvider(page) {
  log('Role settings and attributes of the user pool');
  await page.getByRole('link', { name: userPoolId, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: userPoolId }).waitFor();
  await page.getByRole('button', { name: 'Edit role settings' }).click();
  await page.getByRole('radio', { name: 'Choose role with rules' }).check();
  await page.getByRole('textbox', { name: 'Claim' }).fill('custom:team');
  await choose(page, page.getByRole('button', { name: /Operator/ }), 'Starts With');
  await page.getByRole('textbox', { name: 'Value' }).fill('dev');
  await choose(page, page.getByRole('button', { name: /^Role assignment Role/ }), guestRole);
  await screenshot(page, 'edit-role-settings');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Role settings updated.');
  await page.getByText(`custom:team Starts With dev: ${guestRole}`).waitFor();

  await page.getByRole('button', { name: 'Edit attributes for access control' }).click();
  await page.getByRole('radio', { name: 'Use custom mappings' }).check();
  await page.getByPlaceholder('Enter a tag key').fill('team');
  await page.getByPlaceholder('Enter a claim').fill('custom:team');
  await screenshot(page, 'edit-attributes');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Attributes for access control updated.');
  await page.getByText('team: custom:team').waitFor();
  await screenshot(page, 'provider');
}

async function addAndDeleteProvider(page) {
  log('Add, change and delete a provider');
  await page.goto(`${BASE_URL}${poolPath()}`);
  await page.getByRole('button', { name: 'Add identity provider' }).click();
  await page.getByRole('radio', { name: /^Twitter/ }).check();
  await page.getByRole('textbox', { name: 'Consumer key' }).fill('smoke-key');
  await page.getByRole('textbox', { name: 'Consumer secret' }).fill('smoke-secret');
  await screenshot(page, 'add-provider');
  await page.getByRole('button', { name: 'Add identity provider' }).click();
  await expectFlash(page, 'Identity provider Twitter added.');

  await page.getByRole('link', { name: 'Twitter', exact: true }).click();
  await page.getByRole('button', { name: 'Edit identity provider details' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit Consumer key' });
  await dialog.getByRole('textbox', { name: 'Consumer key' }).fill('smoke-key-2');
  await dialog.getByRole('textbox', { name: 'Consumer secret' }).fill('smoke-secret-2');
  await screenshot(page, 'edit-consumer-key');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Consumer key updated.');
  await page.getByText('smoke-key-2').waitFor();

  await page.getByRole('button', { name: 'Delete identity provider' }).click();
  await page
    .getByRole('dialog', { name: 'Delete identity provider?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expectFlash(page, 'Identity provider Twitter deleted.');
  await page.getByRole('link', { name: 'Twitter', exact: true }).waitFor({ state: 'detached' });
}

async function editGuestAccess(page) {
  log('Guest access and the authenticated role');
  await page.getByRole('button', { name: 'Deactivate guest access' }).click();
  await page
    .getByRole('dialog', { name: 'Deactivate guest access?' })
    .getByRole('button', { name: 'Deactivate' })
    .click();
  await expectFlash(page, 'Guest access deactivated.');
  await page.getByRole('button', { name: 'Edit guest access' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit guest access' }).waitFor();
  await page.getByText('Guest access is inactive').waitFor();
  await screenshot(page, 'edit-guest-access');
  await page.getByRole('button', { name: 'Activate guest access' }).click();
  await expectFlash(page, 'Guest access activated.');
  await page.getByRole('button', { name: 'Deactivate guest access' }).waitFor();
}

async function editProperties(page) {
  log('Identity pool properties');
  await page.getByRole('tab', { name: 'Identity pool properties' }).click();
  await page.getByRole('button', { name: 'Edit identity pool name' }).click();
  let dialog = page.getByRole('dialog', { name: 'Edit identity pool name' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill(newPoolName);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Identity pool renamed to ${newPoolName}.`);

  await page.getByRole('button', { name: 'Edit basic (classic) authentication' }).click();
  dialog = page.getByRole('dialog', { name: 'Edit basic (classic) authentication' });
  await dialog.getByRole('checkbox', { name: /Activate basic flow/ }).check();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Basic (classic) authentication updated.');

  await page.getByRole('button', { name: 'Manage tags' }).click();
  dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByPlaceholder('Enter value').fill('changed');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Tags for identity pool ${newPoolName} updated.`);
  await page.getByRole('cell', { name: 'changed' }).waitFor();
  await screenshot(page, 'pool-properties');
  const { identityPool } = await apiJson(poolPath());
  if (identityPool.providers.length !== 1 || !identityPool.allowUnauthenticatedIdentities) {
    throw new Error(`A save changed another setting: ${JSON.stringify(identityPool)}`);
  }
}

async function emptyIdentityBrowser(page) {
  log('Identity browser');
  await page.getByRole('tab', { name: 'Identity browser' }).click();
  await page.getByText('No identities', { exact: true }).waitFor();
  await screenshot(page, 'identity-browser');
}

async function deletePool(page) {
  log('Delete the pool from the list');
  await openPage(
    page,
    `${BASE_URL}/cognito/identity-pools`,
    page.getByRole('heading', { level: 1, name: /Identity pools/ }),
  );
  await page.getByPlaceholder('Search identity pools by name or ID').fill(newPoolName);
  await page.getByRole('radio', { name: `Select ${newPoolName}` }).check();
  await screenshot(page, 'list');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Delete identity pool ${newPoolName}?` });
  await dialog.getByRole('textbox').fill(newPoolName);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Identity pool ${newPoolName} deleted.`);
  const response = await fetch(`${API_URL}${poolPath()}`);
  if (response.status !== 404) throw new Error(`The pool still answers ${response.status}.`);
  poolId = '';
}

async function cleanUp() {
  const paths = [
    ...(poolId ? [poolPath()] : []),
    // Cognito keeps a pool that has a domain, and the setup made one
    ...(userPoolId
      ? [`/cognito/user-pools/${userPoolId}/domain`, `/cognito/user-pools/${userPoolId}`]
      : []),
    `/iam/roles/${authenticatedRole}`,
    `/iam/roles/${guestRole}`,
  ];
  for (const apiPath of paths) await fetch(`${API_URL}${apiPath}`, { method: 'DELETE' });
  log('Cleaned up');
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await runWizard(page, await createUserPool());
    await editProvider(page);
    await addAndDeleteProvider(page);
    await editGuestAccess(page);
    await editProperties(page);
    await emptyIdentityBrowser(page);
    await deletePool(page);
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
  problems.push(...transientProblems);
} finally {
  await cleanUp().catch((error) => problems.push(`clean-up failed: ${error.message}`));
}

if (problems.length > 0) {
  console.error(`[cognito-identity-pools smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
