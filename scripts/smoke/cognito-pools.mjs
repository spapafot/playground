// Browser smoke test for the Cognito pools area: the setup wizard, the quick setup
// guide, the overview (rename), the
// feature plan, tags, user pool security (deletion protection), the list's delete (refused while
// protected, then done) and the provisioned limits tab. Needs the API, the web dev server and the
// emulator running. Everything it creates is deleted at the end.
// Usage: node scripts/smoke/cognito-pools.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { expectTitle } from './lib/expect-title.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const GUIDE_URL =
  /\/cognito\/user-pools\/([^/]+)\/applications\/app-clients\/[^/]+\/quick-setup-guide/;
const RETURN_URL = 'https://localhost:3000/callback';
const DELETION_PROTECTION_REFUSAL = 'deletion protection is activated';

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cognito-pools');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const appName = `lc-cog-pools-smoke-app-${suffix}`;
const poolName = `lc-cog-pools-smoke-${suffix}`;

const problems = [];
const transientProblems = [];
/** API failures a step provokes on purpose, as [method, URL pattern]; each is allowed once. */
const expectedApiFailures = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let poolId = '';
/** A second pool, for the pool switcher. */
let otherPool = null;

function log(message) {
  console.log(`[cognito-pools smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function isExpectedFailure(method, url) {
  const index = expectedApiFailures.findIndex(
    ([expectedMethod, pattern]) => expectedMethod === method && pattern.test(url),
  );
  if (index === -1) return false;
  expectedApiFailures.splice(index, 1);
  return true;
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
    if (isExpectedFailure(method, url)) return;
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
    for (const warmUpPath of [
      '/cognito/user-pools',
      '/cognito/user-pools/provisioned-limits',
      '/cognito/set-up-your-application',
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
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

function sideNavigationLink(page, name) {
  return page
    .getByRole('navigation', { name: 'Service navigation' })
    .getByRole('link', { name, exact: true });
}

/**
 * The shell's side navigation can close by itself on a later page (Cloudscape closes it when it
 * measures too little room, which can happen while a modal opens). A closed navigation stays
 * in the DOM, so the toolbar toggle tells its state.
 */
async function clickSideNavigationLink(page, name) {
  const toggle = page.getByRole('button', { name: 'Open service navigation' });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await sideNavigationLink(page, name).click();
}

async function runWizard(page) {
  log('Set up resources for your application');
  await openPage(
    page,
    `${BASE_URL}/cognito/set-up-your-application`,
    page.getByRole('heading', { level: 1, name: 'Set up resources for your application' }),
  );
  await expectTitle(page, 'Set up resources for your application | Cognito');
  await page.getByRole('radio', { name: /Single-page application \(SPA\)/ }).check();
  const nameInput = page.getByRole('textbox', { name: 'Name your application' });
  if (!(await nameInput.inputValue()).startsWith('My SPA app - ')) {
    throw new Error('The default application name did not follow the application type.');
  }
  await nameInput.fill(appName);
  await page.getByRole('checkbox', { name: /Email/ }).check();
  await page.getByRole('button', { name: /Select attributes/ }).click();
  await page.getByRole('option', { name: /^name/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Return URL' }).fill(RETURN_URL);
  await screenshot(page, 'wizard');
  await page.getByRole('button', { name: 'Create user directory' }).click();

  await page.waitForURL(GUIDE_URL);
  poolId = decodeURIComponent(GUIDE_URL.exec(page.url())?.[1] ?? '');
  await page.getByRole('heading', { level: 1, name: /^Set up your application: / }).waitFor();
  await expectFlash(page, /User pool User pool - [a-z0-9]{6} created\./);
  const { userPool } = await apiJson(`/cognito/user-pools/${poolId}`);
  if (!userPool.domain) throw new Error('The wizard did not create a domain.');
  log(`Created ${poolId} with domain ${userPool.domain}`);
}

async function quickSetupGuide(page) {
  log('Quick setup guide');
  await page.getByText(`/${poolId}/.well-known/jwks.json`, { exact: false }).first().waitFor();
  await page.getByRole('radio', { name: /^Angular/ }).check();
  await page.getByLabel('Add the code to main.ts', { exact: true }).waitFor();
  await screenshot(page, 'quick-setup-guide');

  log('The sign-in page of the emulator');
  const loginUrl = await page.getByText(/\/login\?client_id=/).innerText();
  // Opened as from the address bar: the emulator refuses the link of another site
  const context = await page.context().browser().newContext({ ignoreHTTPSErrors: true });
  try {
    const loginPage = await context.newPage();
    await loginPage.goto(loginUrl.trim());
    await loginPage.getByRole('heading', { name: 'Sign in' }).waitFor();
  } finally {
    await context.close();
  }
  await page.getByRole('button', { name: 'Go to overview' }).click();
  await page.getByRole('heading', { level: 1, name: /^Overview: User pool - / }).waitFor();
  await page.getByRole('link', { name: 'View quick setup guide' }).waitFor();
}

async function renamePool(page) {
  log('Overview and rename');
  await page.getByRole('button', { name: 'Copy User pool ID' }).waitFor();
  await page.getByText('Current Region', { exact: true }).waitFor();
  await expectTitle(page, 'Overview | User pool - ');
  await screenshot(page, 'overview');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename user pool' });
  await dialog.getByRole('textbox', { name: 'User pool name' }).fill(poolName);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `User pool renamed to ${poolName}.`);
  await page.getByRole('heading', { level: 1, name: `Overview: ${poolName}` }).waitFor();
  await expectTitle(page, `Overview | ${poolName} | Cognito`);
}

async function createOtherPool() {
  const { userPool } = await apiJson('/cognito/user-pools/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationType: 'machine-to-machine',
      applicationName: `${appName}-other`,
      signInIdentifiers: [],
      selfRegistration: false,
      requiredAttributes: [],
    }),
  });
  otherPool = userPool;
}

async function switchPool(page) {
  log('Pool switcher');
  await createOtherPool();
  const navigation = page.getByRole('navigation', { name: 'Service navigation' });
  await navigation.getByRole('button', { name: `Current user pool ${poolName}` }).click();
  await page.getByRole('option', { name: new RegExp(otherPool.id) }).click();
  await page.getByRole('heading', { level: 1, name: `Overview: ${otherPool.name}` }).waitFor();
  await screenshot(page, 'pool-switcher');
  await navigation.getByRole('button', { name: `Current user pool ${otherPool.name}` }).click();
  await page.getByRole('option', { name: new RegExp(poolId) }).click();
  await page.getByRole('heading', { level: 1, name: `Overview: ${poolName}` }).waitFor();
  await navigation.getByRole('link', { name: 'View all', exact: true }).waitFor();
}

async function switchPlan(page) {
  log('Feature plan');
  await page.getByRole('link', { name: 'Essentials', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Feature plan' }).waitFor();
  await page.getByRole('button', { name: 'Switch to Plus' }).click();
  const dialog = page.getByRole('dialog', { name: 'Switch to Plus?' });
  await dialog.getByRole('button', { name: 'Switch to Plus' }).click();
  await expectFlash(page, `User pool ${poolName} switched to the Plus plan.`);
  await page.getByRole('button', { name: 'Switch to Essentials' }).waitFor();
  await screenshot(page, 'feature-plan-plus');
}

async function editTags(page) {
  log('Tags');
  await clickSideNavigationLink(page, 'Tags');
  await page.getByRole('heading', { level: 1, name: 'Tags' }).waitFor();
  await page.getByText('This user pool does not have any tags.').waitFor();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').fill('team');
  await dialog.getByPlaceholder('Enter value').fill('lc-cog-pools-smoke');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Tags for user pool ${poolName} updated successfully.`);
  await page.getByRole('rowheader', { name: 'team' }).waitFor();
  const { tags } = await apiJson(`/cognito/user-pools/${poolId}/tags`);
  if (tags.team !== 'lc-cog-pools-smoke')
    throw new Error(`Unexpected tags: ${JSON.stringify(tags)}`);
  await screenshot(page, 'tags');
}

async function setDeletionProtection(page, activate) {
  await clickSideNavigationLink(page, 'User pool security');
  await page.getByRole('heading', { level: 1, name: /User pool security/ }).waitFor();
  await page.getByRole('button', { name: 'Edit deletion protection' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit deletion protection' }).waitFor();
  const checkbox = page.getByRole('checkbox', { name: /Activate deletion protection/ });
  await checkbox.setChecked(activate);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Deletion protection for user pool ${poolName} updated.`);
  await page.getByText(activate ? 'Active' : 'Inactive', { exact: true }).waitFor();
}

async function openDeleteDialog(page) {
  await openPage(
    page,
    `${BASE_URL}/cognito/user-pools`,
    page.getByRole('heading', { level: 1, name: /User pools/ }),
  );
  await page.getByPlaceholder('Search user pools by name or ID').fill(poolName);
  await page.getByRole('radio', { name: `Select ${poolName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Delete user pool ${poolName}?` });
  // The wizard gave the pool a domain, and Cognito deletes no pool that has one
  await dialog.getByRole('checkbox', { name: /^Delete Cognito domain / }).check();
  await dialog.getByRole('textbox').fill(poolName);
  return dialog;
}

async function deletePool(page) {
  log('User pool security: activate deletion protection');
  await setDeletionProtection(page, true);
  await screenshot(page, 'user-pool-security');

  log('List: delete is refused while protected');
  let dialog = await openDeleteDialog(page);
  expectedApiFailures.push(['DELETE', new RegExp(`/api/cognito/user-pools/${poolId}\\?domain=`)]);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog.getByText(DELETION_PROTECTION_REFUSAL, { exact: false }).waitFor();
  await screenshot(page, 'delete-refused');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  log('Deactivate deletion protection and delete from the list');
  await page.getByRole('link', { name: poolName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Overview: ${poolName}` }).waitFor();
  await setDeletionProtection(page, false);
  dialog = await openDeleteDialog(page);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `User pool ${poolName} deleted.`);
  await page.getByRole('link', { name: poolName, exact: true }).waitFor({ state: 'detached' });
  const response = await fetch(`${API_URL}/cognito/user-pools/${poolId}`);
  if (response.status !== 404) throw new Error(`The pool still answers ${response.status}.`);
  poolId = '';
  await screenshot(page, 'after-delete');
}

async function provisionedLimits(page) {
  log('Provisioned limits tab');
  await page.getByRole('tab', { name: /Provisioned limits/ }).click();
  await page.getByRole('heading', { level: 1, name: /Provisioned limits/ }).waitFor();
  await expectTitle(page, 'Provisioned limits | Cognito');
  await page.getByRole('button', { name: /Choose a category/ }).click();
  await page.getByRole('option', { name: 'UserAuthentication', exact: true }).click();
  await page
    .getByText(/^\d+ requests per second$/)
    .first()
    .waitFor();
  await screenshot(page, 'provisioned-limits');
}

async function cleanUp() {
  for (const id of [poolId, otherPool?.id]) {
    if (id) await deleteLeftPool(id);
  }
}

async function deleteLeftPool(id) {
  const poolPath = `${API_URL}/cognito/user-pools/${encodeURIComponent(id)}`;
  await fetch(`${poolPath}/deletion-protection`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deletionProtection: 'INACTIVE' }),
  }).catch(() => {});
  const { userPool } = await fetch(poolPath)
    .then((response) => response.json())
    .catch(() => ({}));
  const query = userPool?.domain ? `?domain=${userPool.domain}` : '';
  await fetch(`${poolPath}${query}`, { method: 'DELETE' }).catch(() => {});
  log(`Cleaned up ${id}`);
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
    await runWizard(page);
    await quickSetupGuide(page);
    await renamePool(page);
    await switchPool(page);
    await switchPlan(page);
    await editTags(page);
    await deletePool(page);
    await provisionedLimits(page);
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
  console.error(`[cognito-pools smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
