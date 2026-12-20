// Browser smoke test for the DynamoDB pages beyond tables and items: the dashboard, favorites,
// table settings pages and tabs, indexes and their warm throughput, streams, backups, exports,
// imports, bulk put, the PartiQL editor and CSV downloads. Needs the API, the web dev server and
// the emulator running.
// Usage: node scripts/smoke/dynamodb-features.mjs [screenshot directory]
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
// Index creation, exports, imports and bulk puts take several seconds in the emulator
const LONG_STEP_TIMEOUT_MS = 90_000;
const POLL_INTERVAL_MS = 1000;
const SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 600;
const SCREENSHOT_SETTLE_MS = 400;
const VIEWPORT = { width: 1440, height: 1000 };
const CLOUDSCAPE_WARNING_PREFIX = '[AwsUi]';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'dynamodb-features');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const tableName = `lc-ddb-feat-${suffix}`;
const importedTable = `${tableName}-imp`;
const restoredTable = `${tableName}-res`;
const backupName = `${tableName}-bak`;
const bucket = `lc-ddb-feat-${suffix}`;
const missingStreamArn = `arn:aws:kinesis:us-east-1:000000000000:stream/${tableName}-missing`;
const BULK_ITEM_KEY = 'bulk-1';

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[dynamodb-features smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) transientErrorCount += 1;
  else if (!isWarmingUp) problems.push(problem);
}

/** Calls the API; a missing resource answers null, every other failure throws. */
async function api(method, apiPath, body) {
  const isText = typeof body === 'string';
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined || isText ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined || isText ? body : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  const isJson = response.headers.get('content-type')?.includes('application/json') ?? false;
  return response.status === 404 || !isJson ? null : response.json();
}

/** Cleanup goes on after a failed call, so one leftover doesn't keep the others. */
async function tryApi(method, apiPath) {
  await api(method, apiPath).catch((error) => log(`Cleanup: ${error.message}`));
}

/** Waits until the table is ACTIVE; a table that doesn't exist counts as done. */
async function waitForTableActive(name) {
  const deadline = Date.now() + LONG_STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const body = await api('GET', `/dynamodb/tables/${name}`);
    if (!body || body.table.status === 'ACTIVE') return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Table ${name} did not become active`);
}

async function setUp() {
  log(`Creating bucket ${bucket} and table ${tableName}`);
  await api('POST', '/s3/buckets', { name: bucket });
  const putObject = (key, text) =>
    api('PUT', `/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`, text);
  await putObject('import/data.csv', 'pk,name\nrow-1,One\nrow-2,Two\n');
  await putObject('bulk/items.json', JSON.stringify({ Item: { pk: { S: BULK_ITEM_KEY } } }));
  await api('POST', '/dynamodb/tables', {
    name: tableName,
    partitionKey: { name: 'pk', type: 'S' },
  });
  await waitForTableActive(tableName);
}

async function cleanUp() {
  // Tables that are still being restored or imported can't be deleted yet
  for (const name of [restoredTable, importedTable]) {
    await waitForTableActive(name).catch((error) => log(`Cleanup: ${error.message}`));
  }
  const listed = await api('GET', `/dynamodb/backups?tableName=${tableName}`).catch(() => null);
  for (const backup of listed?.backups ?? []) {
    await tryApi('DELETE', `/dynamodb/backups/${encodeURIComponent(backup.arn)}`);
  }
  for (const name of [tableName, importedTable, restoredTable]) {
    await tryApi('DELETE', `/dynamodb/tables/${name}`);
  }
  await tryApi('POST', `/s3/buckets/${bucket}/empty`);
  await tryApi('DELETE', `/s3/buckets/${bucket}`);
}

function createSmoke(page) {
  const smoke = {
    /** Opens a path, with one reload when the dev server re-bundled its dependencies. */
    async open(urlPath, readyLocator) {
      const transientErrorsBefore = transientErrorCount;
      await page.goto(`${BASE_URL}${urlPath}`);
      try {
        await readyLocator.waitFor();
      } catch (error) {
        if (transientErrorCount === transientErrorsBefore) throw error;
        await page.goto(`${BASE_URL}${urlPath}`);
        await readyLocator.waitFor();
      }
    },
    async screenshot(label) {
      screenshotIndex += 1;
      await page.waitForTimeout(SCREENSHOT_SETTLE_MS);
      const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
      await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
    },
    heading: (text) => page.getByRole('heading', { name: text }).first(),
    button: (text) => page.getByRole('button', { name: text, exact: true }).first(),
    field: (label) => page.getByRole('textbox', { name: label }).first(),
    async expectText(text, timeout = STEP_TIMEOUT_MS) {
      await page.getByText(text, { exact: false }).first().waitFor({ timeout });
    },
    /** Opens a tab of the test table and waits for a heading of that tab. */
    async openTable(tab, readyHeading) {
      await smoke.open(`/dynamodb/tables/${tableName}?tab=${tab}`, smoke.heading(readyHeading));
    },
  };
  return smoke;
}

const steps = {
  async dashboard(smoke) {
    await smoke.open('/dynamodb/dashboard', smoke.heading('Resources'));
    await smoke.heading('Alarms').waitFor();
    await smoke.screenshot('dashboard');
  },

  async favorites(smoke, page) {
    await smoke.open('/dynamodb/tables', smoke.heading(/^Tables/));
    await page.getByRole('button', { name: `Add ${tableName} to favorites` }).click();
    await page.getByRole('button', { name: `Remove ${tableName} from favorites` }).waitFor();
    await smoke.screenshot('tables-favorite');
  },

  async pointInTimeRecovery(smoke, page) {
    await smoke.openTable('overview', /General information/);
    await smoke.expectText('Protect your DynamoDB table from accidental writes and deletes');
    await smoke.screenshot('table-settings');
    await page.getByRole('link', { name: 'Edit PITR' }).click();
    await page.getByRole('checkbox', { name: 'Turn on point-in-time recovery' }).check();
    await smoke.screenshot('edit-pitr');
    await smoke.button('Save changes').click();
    await smoke.expectText(`Point-in-time recovery for ${tableName} is on.`);
  },

  async globalIndex(smoke, page) {
    await smoke.openTable('indexes', /Global secondary indexes/);
    await page.getByRole('link', { name: 'Create index' }).click();
    await smoke.field('Index partition key name').fill('status');
    await smoke.field('Index name').fill('by-status');
    await smoke.screenshot('create-index');
    await smoke.button('Create index').click();
    await smoke.expectText('Creating the by-status index.');
    const indexRow = page.getByRole('row').filter({ hasText: 'by-status' });
    await indexRow.getByText('Active', { exact: true }).waitFor({ timeout: LONG_STEP_TIMEOUT_MS });
    await smoke.screenshot('indexes-tab');
  },

  async globalIndexWarmThroughput(smoke, page) {
    const readUnits = page.getByRole('spinbutton', { name: 'Read units per second of by-status' });
    await smoke.open(`/dynamodb/tables/${tableName}/edit-warm-throughput`, readUnits);
    await readUnits.fill('15000');
    await smoke.screenshot('edit-warm-throughput');
    await smoke.button('Save changes').click();
    await smoke.expectText(`The warm throughput of ${tableName} is being increased.`);
    const indexRow = page.getByRole('row').filter({ hasText: 'Global secondary index' });
    await indexRow.getByText('15,000', { exact: true }).waitFor();
    await smoke.screenshot('warm-throughput');
  },

  async permissions(smoke, page) {
    await smoke.openTable('permissions', /Resource-based policy for table/);
    await page.getByRole('link', { name: 'Create table policy' }).click();
    await page.locator('.ace_editor').first().waitFor();
    await page.waitForTimeout(EDITOR_SETTLE_MS);
    await smoke.button('Create policy').click();
    await smoke.expectText(`The resource-based policy of ${tableName} was saved.`);
    await smoke.expectText('"Version"');
    await smoke.screenshot('permissions-tab');
  },

  async monitor(smoke) {
    await smoke.openTable('monitor', /CloudWatch metrics/);
    await smoke.screenshot('monitor-tab');
  },

  async streams(smoke, page) {
    await smoke.openTable('exports', /DynamoDB stream details/);
    // The Kinesis container comes first, as in the console, so the stream's button is the last
    await page.getByRole('button', { name: 'Turn on', exact: true }).last().click();
    const streamDialog = page.getByRole('dialog', { name: 'Turn on DynamoDB stream' });
    await streamDialog.getByRole('button', { name: 'Turn on stream' }).click();
    await smoke.expectText(`The DynamoDB stream of ${tableName} is on.`);
    // With the stream on, the only "Turn on" left is the Kinesis one
    await smoke.button('Turn on').click();
    const kinesisDialog = page.getByRole('dialog', { name: 'Turn on streaming to Kinesis' });
    await kinesisDialog
      .getByRole('textbox', { name: 'Kinesis data stream ARN' })
      .fill(missingStreamArn);
    await kinesisDialog.getByRole('button', { name: 'Turn on stream' }).click();
    await smoke.expectText('Enable failed', LONG_STEP_TIMEOUT_MS);
    await smoke.screenshot('exports-and-streams-tab');
  },

  async backup(smoke, page) {
    await smoke.open(`/dynamodb/backups/create?table=${tableName}`, smoke.heading('Create backup'));
    await smoke.field('Backup name').fill(backupName);
    await smoke.button('Create backup').click();
    await smoke.expectText(`Creating the backup ${backupName} of ${tableName}.`);
    const backupRow = page.getByRole('row').filter({ hasText: backupName });
    await backupRow.getByText('Available').waitFor({ timeout: LONG_STEP_TIMEOUT_MS });
    await smoke.screenshot('backups-tab');
    await smoke.open('/dynamodb/backups', smoke.heading(/^Backups/));
    await page.getByRole('radio', { name: `Select ${backupName}`, exact: true }).check();
    await smoke.button('Restore').click();
    await smoke.field('Name of restored table').fill(restoredTable);
    await smoke.screenshot('restore-backup');
    await smoke.button('Restore').click();
    await smoke.expectText(`Restoring to the new table ${restoredTable}.`);
  },

  async exportToS3(smoke, page) {
    await smoke.open(
      `/dynamodb/exports/create?table=${tableName}`,
      smoke.heading('Export table to Amazon S3'),
    );
    await smoke.field('Destination S3 bucket').fill(`s3://${bucket}/exports/`);
    await smoke.screenshot('export-table');
    await smoke.button('Export').click();
    await smoke.expectText(`Exporting ${tableName} to S3.`);
    await smoke.open('/dynamodb/exports', smoke.heading(/^Exports/));
    const exportRow = page.getByRole('row').filter({ hasText: tableName });
    await exportRow.getByText('Completed').waitFor({ timeout: LONG_STEP_TIMEOUT_MS });
    await smoke.screenshot('exports');
  },

  async importFromS3(smoke, page) {
    await smoke.open('/dynamodb/imports/create', smoke.heading('Import from S3'));
    await smoke.field('Source S3 URL').fill(`s3://${bucket}/import/`);
    await page.getByRole('radio', { name: 'CSV', exact: true }).check();
    await page.getByPlaceholder('Enter name for table').fill(importedTable);
    await page.getByPlaceholder('Enter the partition key name').fill('pk');
    await smoke.screenshot('import-table');
    await smoke.button('Import').click();
    await smoke.expectText(`Importing into the new table ${importedTable}.`);
    const importRow = page.getByRole('row').filter({ hasText: importedTable });
    await importRow.getByText('Completed').waitFor({ timeout: LONG_STEP_TIMEOUT_MS });
    await smoke.screenshot('imports');
  },

  async bulkPut(smoke, page) {
    await smoke.open(
      `/dynamodb/bulk-put-items/create?table=${tableName}`,
      smoke.heading('Start bulk put'),
    );
    await smoke.field('Source S3 URL').fill(`s3://${bucket}/bulk/`);
    await smoke.field('Report S3 URL').fill(`s3://${bucket}/reports/`);
    await smoke.screenshot('start-bulk-put');
    await smoke.button('Start bulk put').click();
    await smoke.expectText(`Putting items into ${tableName}.`);
    const operationRow = page.getByRole('row').filter({ hasText: tableName });
    await operationRow.getByText('Completed').waitFor({ timeout: LONG_STEP_TIMEOUT_MS });
    await smoke.screenshot('bulk-operations');
  },

  async partiql(smoke, page) {
    await smoke.open('/dynamodb/partiql', smoke.heading('PartiQL editor'));
    await page.getByRole('radio', { name: `Table: ${tableName}`, exact: true }).check();
    await smoke.button('Run').click();
    await smoke.expectText(BULK_ITEM_KEY);
    await smoke.screenshot('partiql-editor');
  },

  async csvDownload(smoke, page) {
    await smoke.open(
      `/dynamodb/explore/${tableName}`,
      page.getByRole('link', { name: BULK_ITEM_KEY }),
    );
    const navigation = page.getByRole('navigation', { name: 'Service navigation' });
    const exploreHref = await navigation
      .getByRole('link', { name: 'Explore items' })
      .getAttribute('href');
    if (exploreHref !== `/dynamodb/explore/${tableName}`) {
      throw new Error(`Explore items links to ${exploreHref}`);
    }
    await smoke.button('Actions').click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Download results to CSV' }).click();
    const file = await download;
    if (!file.suggestedFilename().endsWith('.csv')) {
      throw new Error(`Unexpected download ${file.suggestedFilename()}`);
    }
    await smoke.screenshot('explore-items');
  },
};

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT, acceptDownloads: true });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  page.on('console', (message) => {
    // Cloudscape reports misused components as warnings with this prefix
    if (message.type() === 'warning' && message.text().includes(CLOUDSCAPE_WARNING_PREFIX)) {
      recordProblem(`console warning: ${message.text()}`);
      return;
    }
    if (message.type() !== 'error' || message.text().startsWith('Failed to load resource')) return;
    recordProblem(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 400) {
      recordProblem(`API ${response.request().method()} ${response.url()} -> ${response.status()}`);
    }
  });
  const smoke = createSmoke(page);

  try {
    await setUp();
    log('Warming up the dev server');
    isWarmingUp = true;
    for (const warmUpPath of [
      '/dynamodb/dashboard',
      `/dynamodb/tables/${tableName}?tab=monitor`,
      `/dynamodb/tables/${tableName}/edit-pitr`,
      `/dynamodb/tables/${tableName}/edit-warm-throughput`,
      '/dynamodb/partiql',
      '/dynamodb/backups',
      '/dynamodb/exports/create',
      '/dynamodb/imports/create',
      '/dynamodb/bulk-put-items/create',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
    for (const [stepName, step] of Object.entries(steps)) {
      await step(smoke, page);
      log(`Checked ${stepName}`);
    }
  } catch (error) {
    await smoke.screenshot('failed-step').catch(() => {});
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp().catch((error) => log(`Cleanup failed: ${error.message}`));
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[dynamodb-features smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
