// Browser smoke test for the Secrets Manager list and the "Store a new secret" wizard. Needs the
// API, the web dev server and the emulator. It stores three secrets through the wizard (key/value
// with a tag and a resource policy, plaintext, and credentials for another database), checks each
// one in the list and its stored value through the API, checks the list filter, and deletes the
// secrets again through the API.
// Usage: node scripts/smoke/secretsmanager-store.mjs [screenshot directory]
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
const LIST_PATH = '/secretsmanager/listsecrets';
const STORE_PATH = '/secretsmanager/newsecret';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const FILTER_PLACEHOLDER =
  'Filter secrets by name, description, tag key, tag value, owning service or primary Region';

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'secretsmanager-store');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const keyValueName = `lc-sm-smoke-${suffix}/api-key`;
const plaintextName = `lc-sm-smoke-${suffix}-token`;
const databaseName = `lc-sm-smoke-${suffix}-db`;
const storedNames = [keyValueName, plaintextName, databaseName];
// Not part of any name, so filtering by it finds the tagged secret only
const tagValue = `team-${Math.random().toString(36).slice(2, 8)}`;
const plaintextValue = `token-${suffix}`;
const policy = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 'secretsmanager:GetSecretValue',
      Resource: '*',
    },
  ],
});

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[secretsmanager-store smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function secretApiPath(name, suffixPath = '') {
  return `/secretsmanager/secrets/${encodeURIComponent(name)}${suffixPath}`;
}

async function api(method, apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`, { method });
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
    for (const warmUpPath of [LIST_PATH, STORE_PATH]) {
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

async function typeIntoCodeEditor(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  // Typing key by key races ace's live autocompletion, which swallows some keys
  await page.keyboard.insertText(text);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function clickNext(page) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
}

async function chooseSecretType(page, label) {
  await page.getByRole('radio', { name: label }).check();
}

/** From step 2 with the name filled: skips rotation, checks the review and stores. */
async function finishWizard(page, name, label) {
  await clickNext(page);
  await page.getByRole('checkbox', { name: 'Automatic rotation' }).waitFor();
  await clickNext(page);
  await page.getByRole('heading', { name: 'Secret configuration' }).waitFor();
  await page.getByText(name, { exact: true }).first().waitFor();
  await screenshot(page, `${label}-review`);
  await page.getByRole('button', { name: 'Store', exact: true }).click();
  await expectFlash(page, `Secret ${name} stored.`);
  await page.waitForURL(`**/secretsmanager/secret/${encodeURIComponent(name)}`);
  await screenshot(page, `${label}-stored`);
  log(`Stored ${name}`);
}

async function storeKeyValueSecret(page) {
  await openPage(page, `${BASE_URL}${LIST_PATH}`, page.getByRole('heading', { name: /^Secrets/ }));
  await page
    .getByText(/^Last updated /)
    .first()
    .waitFor();
  await screenshot(page, 'list');
  await page.getByRole('button', { name: 'Create a secret or a cross-account replica' }).click();
  await page.getByRole('menuitem', { name: 'Store a new secret' }).click();
  await page.getByRole('radio', { name: /Other type of secret/ }).waitFor();
  await chooseSecretType(page, /Other type of secret/);
  await page.getByRole('textbox', { name: 'Secret key 1' }).fill('apiKey');
  await page.getByRole('textbox', { name: 'Secret value 1' }).fill('abc123');
  await page.getByRole('button', { name: '+ Add row' }).click();
  await page.getByRole('textbox', { name: 'Secret key 2' }).fill('endpoint');
  await page.getByRole('textbox', { name: 'Secret value 2' }).fill('https://example.com');
  await screenshot(page, 'key-value-step1');
  await clickNext(page);

  await page.getByRole('textbox', { name: 'Secret name' }).fill(keyValueName);
  await page.getByRole('textbox', { name: 'Description' }).fill('Smoke test API key');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('Enter key').fill('lc-smoke');
  await page.getByPlaceholder('Enter value').fill(tagValue);
  await page.getByRole('button', { name: 'Edit permissions' }).click();
  await typeIntoCodeEditor(page, policy);
  // Next must not drop the policy that is typed but not saved
  await clickNext(page);
  await page.getByText('The resource policy is not saved').waitFor();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // The container leaves its editor once the policy is kept; the tag row also has a "Remove"
  await page.getByRole('button', { name: 'Edit permissions' }).waitFor();
  await screenshot(page, 'key-value-step2');
  await finishWizard(page, keyValueName, 'key-value');

  const stored = await api('GET', secretApiPath(keyValueName, '/value'));
  const expected = JSON.stringify({ apiKey: 'abc123', endpoint: 'https://example.com' });
  if (stored?.value?.secretString !== expected) {
    throw new Error(`Unexpected key/value secret: ${stored?.value?.secretString}`);
  }
  const storedPolicy = await api('GET', secretApiPath(keyValueName, '/policy'));
  if (!storedPolicy?.policy?.includes('secretsmanager:GetSecretValue')) {
    throw new Error(`The resource policy was not saved: ${JSON.stringify(storedPolicy)}`);
  }
}

async function storePlaintextSecret(page) {
  await openPage(
    page,
    `${BASE_URL}${STORE_PATH}`,
    page.getByRole('radio', { name: /Other type of secret/ }),
  );
  await chooseSecretType(page, /Other type of secret/);
  await page.getByRole('tab', { name: 'Plaintext' }).click();
  await typeIntoCodeEditor(page, plaintextValue);
  await screenshot(page, 'plaintext-step1');
  await clickNext(page);
  await page.getByRole('textbox', { name: 'Secret name' }).fill(plaintextName);
  await finishWizard(page, plaintextName, 'plaintext');

  const stored = await api('GET', secretApiPath(plaintextName, '/value'));
  if (stored?.value?.secretString !== plaintextValue) {
    throw new Error(`Unexpected plaintext secret: ${stored?.value?.secretString}`);
  }
}

async function storeOtherDatabaseSecret(page) {
  await openPage(
    page,
    `${BASE_URL}${STORE_PATH}`,
    page.getByRole('radio', { name: 'Credentials for other database' }),
  );
  await chooseSecretType(page, 'Credentials for other database');
  await page.getByRole('textbox', { name: 'User name' }).fill('admin');
  await page.getByLabel('Password', { exact: true }).fill('s3cret-pass');
  await page.getByRole('checkbox', { name: 'Show password' }).check();
  await page.getByRole('radio', { name: 'MySQL' }).check();
  await page.getByRole('textbox', { name: 'Server address' }).fill('db.internal');
  await page.getByRole('textbox', { name: 'Database name' }).fill('orders');
  await page.getByLabel('Port', { exact: true }).fill('3306');
  await screenshot(page, 'other-database-step1');
  await clickNext(page);
  await page.getByRole('textbox', { name: 'Secret name' }).fill(databaseName);
  await finishWizard(page, databaseName, 'other-database');

  const stored = await api('GET', secretApiPath(databaseName, '/value'));
  const expected = JSON.stringify({
    username: 'admin',
    password: 's3cret-pass',
    engine: 'mysql',
    host: 'db.internal',
    port: 3306,
    dbname: 'orders',
  });
  if (stored?.value?.secretString !== expected) {
    throw new Error(`Unexpected database secret: ${stored?.value?.secretString}`);
  }
}

async function checkList(page) {
  await openPage(page, `${BASE_URL}${LIST_PATH}`, page.getByRole('heading', { name: /^Secrets/ }));
  const filter = page.getByPlaceholder(FILTER_PLACEHOLDER);
  // The list pages 10 rows at a time, so each secret is found through the filter
  for (const name of storedNames) {
    await filter.fill(name);
    await page.getByRole('link', { name, exact: true }).waitFor();
  }
  await filter.fill(tagValue);
  await page.getByRole('link', { name: keyValueName, exact: true }).waitFor();
  for (const name of [plaintextName, databaseName]) {
    await page.getByRole('link', { name, exact: true }).waitFor({ state: 'detached' });
  }
  await page.getByText('Smoke test API key').waitFor();
  await screenshot(page, 'list-filtered-by-tag');
  await filter.fill(`lc-sm-smoke-${suffix}-`);
  for (const name of [plaintextName, databaseName]) {
    await page.getByRole('link', { name, exact: true }).waitFor();
  }
  await page.getByRole('link', { name: keyValueName, exact: true }).waitFor({ state: 'detached' });
  log('Checked the list and its filter');

  const { secrets } = await api('GET', '/secretsmanager/secrets');
  const keyValueSecret = secrets.find((secret) => secret.name === keyValueName);
  if (keyValueSecret?.tags?.['lc-smoke'] !== tagValue) {
    throw new Error(`The tag was not stored: ${JSON.stringify(keyValueSecret?.tags)}`);
  }
}

async function cleanUp() {
  for (const name of storedNames) {
    await api('DELETE', `${secretApiPath(name)}?force=true`).catch((error) =>
      log(`Could not delete ${name}: ${error instanceof Error ? error.message : error}`),
    );
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await storeKeyValueSecret(page);
    await storePlaintextSecret(page);
    await storeOtherDatabaseSecret(page);
    await checkList(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[secretsmanager-store smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
