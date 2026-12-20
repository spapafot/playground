// Browser smoke test for the DynamoDB screens. Needs the API (8787), the web dev server (5173)
// and the emulator running. Usage: node scripts/smoke/dynamodb.mjs [screenshot directory]
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const ACTIVE_TIMEOUT_MS = 45_000;
const EDITOR_SETTLE_MS = 600;
const WARM_UP_SETTLE_MS = 1500;
const VIEWPORT = { width: 1440, height: 1000 };
const CLOUDSCAPE_WARNING_PREFIX = '[AwsUi]';
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'dynamodb');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const tableName = `lc-ddb-smoke-${suffix}`;
const itemPartitionKey = `item-${suffix}`;

const problems = [];
/** Dev server reload errors; they only count as problems when the run fails. */
const transientProblems = [];
let transientErrorCount = 0;
let isWarmingUp = false;
let screenshotIndex = 0;

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function log(message) {
  console.log(`[dynamodb smoke] ${message}`);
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
  return response;
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

function watchPage(page) {
  page.on('console', (message) => {
    if (message.type() === 'error') recordProblem(`console error: ${message.text()}`);
    // Cloudscape reports misused components as warnings with this prefix
    if (message.type() === 'warning' && message.text().includes(CLOUDSCAPE_WARNING_PREFIX)) {
      recordProblem(`console warning: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 400) {
      const request = response.request();
      recordProblem(`API ${request.method()} ${response.url()} -> ${response.status()}`);
    }
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'unknown';
    // Navigation cancels in-flight queries; that is not a failure of the page
    if (request.url().includes('/api/') && reason !== 'net::ERR_ABORTED') {
      recordProblem(`API request failed: ${request.method()} ${request.url()} (${reason})`);
    }
  });
}

/**
 * Runs a step that loads a page. When it fails while the dev server reported a reload error,
 * reloads once and checks the page again, so only errors that persist fail the run.
 */
async function withReloadRetry(page, label, step, afterReload = step) {
  const errorCountBefore = transientErrorCount;
  try {
    await step();
  } catch (error) {
    if (transientErrorCount === errorCountBefore) throw error;
    log(`Reloading once after a dev server error during "${label}"`);
    await page.reload();
    await page.waitForLoadState('networkidle').catch(() => {});
    await afterReload();
  }
}

/** Visits every lazily loaded page once so Vite bundles them before the real run starts. */
async function warmUp(page) {
  isWarmingUp = true;
  const errorCountBefore = transientErrorCount;
  const warmUpTable = 'lc-ddb-warm-up-missing';
  const warmUpPaths = [
    '/dynamodb/tables',
    '/dynamodb/tables/create',
    `/dynamodb/tables/${warmUpTable}`,
    `/dynamodb/tables/${warmUpTable}/edit-capacity`,
    `/dynamodb/explore/${warmUpTable}`,
    `/dynamodb/explore/${warmUpTable}/create-item`,
  ];
  async function visitAll() {
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  }
  try {
    await visitAll();
    // A dependency re-bundle during the first pass leaves some pages unloaded; one more pass
    // loads them from the new bundle
    if (transientErrorCount > errorCountBefore) await visitAll();
  } catch (error) {
    log(`Warm-up step skipped: ${error instanceof Error ? error.message.split('\n')[0] : error}`);
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectText(page, text, timeout = STEP_TIMEOUT_MS) {
  await page.getByText(text).first().waitFor({ timeout });
}

/** Replaces the text of the code editor through ace, which avoids its bracket pairing. */
async function setEditorText(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor({ timeout: STEP_TIMEOUT_MS });
  await editor.evaluate((element, value) => {
    element.env.editor.setValue(value, 1);
  }, text);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function createTable(page) {
  log(`Creating table ${tableName}`);
  const tablesHeading = page.getByRole('heading', { level: 1, name: /Tables/ });
  await withReloadRetry(
    page,
    'Tables list',
    async () => {
      await page.goto(`${BASE_URL}/dynamodb/tables`);
      await tablesHeading.waitFor({ timeout: STEP_TIMEOUT_MS });
    },
    () => tablesHeading.waitFor({ timeout: STEP_TIMEOUT_MS }),
  );
  await screenshot(page, 'tables-list');
  const createTableHeading = page.getByRole('heading', { level: 1, name: 'Create table' });
  await withReloadRetry(
    page,
    'Create table',
    async () => {
      await page.getByRole('button', { name: 'Create table' }).first().click();
      await createTableHeading.waitFor({ timeout: STEP_TIMEOUT_MS });
    },
    () => createTableHeading.waitFor({ timeout: STEP_TIMEOUT_MS }),
  );
  await page.getByPlaceholder('Enter name for table').fill(tableName);
  await page.getByPlaceholder('Enter the partition key name').fill('pk');
  await page.getByPlaceholder('Enter the sort key name').fill('sk');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('purpose');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'create-table-default-settings');
  await page.getByText('Customize settings', { exact: true }).click();
  await page.getByText('DynamoDB Standard-IA', { exact: true }).waitFor();
  await screenshot(page, 'create-table-customize-settings');
  await page.getByText('Default settings', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Create table', exact: true }).last().click();

  await expectText(page, `Creating the ${tableName} table. It will be available for use shortly.`);
  const row = page.getByRole('row').filter({ hasText: tableName });
  await row.getByText('Active', { exact: true }).waitFor({ timeout: ACTIVE_TIMEOUT_MS });
  await screenshot(page, 'tables-list-with-table');
}

async function visitTablePage(page) {
  log('Opening the table page');
  const generalInformation = page.getByRole('heading', { name: /General information/ });
  await withReloadRetry(
    page,
    'Table page',
    async () => {
      await page.getByRole('link', { name: tableName, exact: true }).click();
      await generalInformation.waitFor({ timeout: STEP_TIMEOUT_MS });
    },
    () => generalInformation.waitFor({ timeout: STEP_TIMEOUT_MS }),
  );
  await page.getByText('pk (String)').first().waitFor();
  await page.getByRole('button', { name: 'Get live item count' }).click();
  await page.waitForLoadState('networkidle');
  await screenshot(page, 'table-settings');
  await page.getByRole('tab', { name: 'Indexes' }).click();
  await page.getByRole('heading', { name: /Global secondary indexes/ }).waitFor();
  await screenshot(page, 'table-indexes');
  await page.getByRole('tab', { name: 'Settings' }).click();
}

async function createItem(page) {
  log('Creating an item in the Form view');
  await withReloadRetry(
    page,
    'Explore items',
    async () => {
      await page.getByRole('link', { name: 'Explore table items' }).click();
      await expectText(page, 'No items');
    },
    () => expectText(page, 'No items'),
  );
  await screenshot(page, 'explore-items-empty');
  const createItemHeading = page.getByRole('heading', { level: 1, name: 'Create item' });
  await withReloadRetry(
    page,
    'Create item',
    async () => {
      await page.getByRole('button', { name: 'Create item' }).first().click();
      await createItemHeading.waitFor({ timeout: STEP_TIMEOUT_MS });
    },
    () => createItemHeading.waitFor({ timeout: STEP_TIMEOUT_MS }),
  );
  await page.getByRole('textbox', { name: 'pk value' }).fill(itemPartitionKey);
  await page.getByRole('textbox', { name: 'sk value' }).fill('first');
  await page.getByRole('button', { name: 'Add new attribute' }).click();
  await page.getByRole('menuitem', { name: 'String', exact: true }).click();
  await page.getByRole('textbox', { name: 'Attribute 3 name' }).fill('color');
  await page.getByRole('textbox', { name: 'Attribute 3 value' }).fill('blue');
  await screenshot(page, 'create-item-form');
  await page.getByRole('button', { name: 'Create item', exact: true }).last().click();
  await expectText(page, 'The item was created successfully.');
  await page.getByRole('link', { name: itemPartitionKey }).waitFor();
  await page.getByRole('cell', { name: 'blue', exact: true }).waitFor();
  await screenshot(page, 'explore-items-with-item');
}

async function editItemInJsonView(page) {
  log('Editing the item in the JSON view');
  const editItemHeading = page.getByRole('heading', { level: 1, name: 'Edit item' });
  await withReloadRetry(
    page,
    'Edit item',
    async () => {
      await page.getByRole('link', { name: itemPartitionKey }).click();
      await editItemHeading.waitFor({ timeout: STEP_TIMEOUT_MS });
    },
    () => editItemHeading.waitFor({ timeout: STEP_TIMEOUT_MS }),
  );
  // The JSON view loads the code editor lazily, the step most likely to meet a re-bundle
  await withReloadRetry(page, 'JSON view', async () => {
    await editItemHeading.waitFor({ timeout: STEP_TIMEOUT_MS });
    await page.getByRole('button', { name: 'JSON view' }).click();
    await page.locator('.ace_editor').first().waitFor({ timeout: STEP_TIMEOUT_MS });
  });
  await screenshot(page, 'edit-item-json-view');
  const editedItem = {
    pk: { S: itemPartitionKey },
    sk: { S: 'first' },
    color: { S: 'green' },
    sizes: { NS: ['1', '2'] },
    details: { M: { active: { BOOL: true } } },
  };
  await setEditorText(page, JSON.stringify(editedItem, null, 2));
  await page.getByRole('button', { name: 'Save and close' }).click();
  await expectText(page, 'The item was saved successfully.');
  await page.getByRole('cell', { name: 'green', exact: true }).waitFor();
  await screenshot(page, 'explore-items-after-edit');
}

async function scanWithFilter(page) {
  log('Scanning with a filter');
  await page.getByText('Filters').first().click();
  await page.getByRole('textbox', { name: '1- Attribute name' }).fill('color');
  await page.getByRole('textbox', { name: '1- Value' }).fill('green');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expectText(page, 'Completed. Items returned: 1.');
  await page.getByRole('link', { name: itemPartitionKey }).waitFor();
  await screenshot(page, 'explore-items-filtered');
}

async function deleteItem(page) {
  log('Deleting the item');
  await page
    .getByRole('checkbox', { name: /^Select item/ })
    .first()
    .check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete items' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete items?' });
  await dialog.waitFor();
  await screenshot(page, 'delete-items-modal');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText(page, '1 item(s) deleted');
  await expectText(page, 'No items');
}

async function deleteTable(page) {
  log('Deleting the table');
  // Explore items has the same h1 and its own "Actions", so wait for a table page container
  const generalInformation = page.getByRole('heading', { name: /General information/ });
  await withReloadRetry(
    page,
    'Table page',
    async () => {
      await page.getByRole('button', { name: 'View table details' }).click();
      await generalInformation.waitFor({ timeout: STEP_TIMEOUT_MS });
    },
    () => generalInformation.waitFor({ timeout: STEP_TIMEOUT_MS }),
  );
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete table' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete table' });
  await dialog.getByPlaceholder('confirm').fill('confirm');
  await screenshot(page, 'delete-table-modal');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText(page, `Deleting the ${tableName} table.`);
  await page.getByRole('heading', { level: 1, name: /Tables/ }).waitFor();
  await page
    .getByRole('link', { name: tableName, exact: true })
    .waitFor({ state: 'detached', timeout: ACTIVE_TIMEOUT_MS });
  await screenshot(page, 'tables-list-after-delete');
}

async function cleanUp() {
  // Answers 404 when the walk already removed the table
  await api('PATCH', `/dynamodb/tables/${tableName}`, { deletionProtection: false }).catch(
    () => {},
  );
  await api('DELETE', `/dynamodb/tables/${tableName}`).catch(() => {});
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  watchPage(page);
  let failure;
  try {
    await warmUp(page);
    await createTable(page);
    await visitTablePage(page);
    await createItem(page);
    await editItemInJsonView(page);
    await scanWithFilter(page);
    await deleteItem(page);
    await deleteTable(page);
  } catch (error) {
    failure = error;
    await screenshot(page, 'failure').catch(() => {});
  } finally {
    if (failure) await cleanUp();
    await browser.close();
  }

  // The page counts as clean only when the walk passed; reload noise matters only on failure
  if (failure) problems.push(...transientProblems);
  if (failure || problems.length > 0) {
    if (failure) log(`FAILED: ${failure instanceof Error ? failure.message : failure}`);
    for (const problem of problems) log(`problem: ${problem}`);
    log(`Screenshots: ${screenshotDirectory}`);
    process.exit(1);
  }
  log(`PASSED. Screenshots: ${screenshotDirectory}`);
}

await main();
