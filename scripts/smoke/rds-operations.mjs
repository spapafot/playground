// Browser smoke test for the RDS operations area: the dashboard counts, the Events list, an event
// subscription created, edited and deleted through the UI, the Recommendations list and split
// panel, and a certificate rotation on Certificate update. Needs the API, the web dev server and
// the emulator running. It seeds a PostgreSQL instance and an SNS topic through the SDK and
// deletes everything it made at the end.
// Usage: node scripts/smoke/rds-operations.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default <repo>/.emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CreateDBInstanceCommand,
  DeleteDBInstanceCommand,
  DeleteEventSubscriptionCommand,
  DescribeDBInstancesCommand,
  DescribeEventSubscriptionsCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  ListTopicsCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';
const EMULATOR_PORT = '9297';
const REGION = 'us-east-1';
const NAME_PREFIX = 'lc-rds-operations-smoke';
const PASSWORD = 'LcSmoke-Pass1';
const ROTATED_CA = 'rds-ca-rsa4096-g1';
const WAIT_SECONDS = 30;
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const COUNT_ATTEMPTS = 3;
const VIEWPORT = { width: 1440, height: 1000 };
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.resolve(scriptDirectory, '../../.emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'rds-operations');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `${NAME_PREFIX}-${suffix}`;
const names = {
  instance: `${prefix}-db`,
  topic: `${prefix}-topic`,
  subscription: `${prefix}-sub`,
};

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[rds-operations smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function emulatorClientConfig() {
  const text = readFileSync(path.join(emulatorDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) =>
    text
      .split(/\r?\n/)
      .find((line) => line.trim().startsWith(key))
      ?.split('=')[1]
      ?.trim();
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return {
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: {
      accessKeyId: value('aws_access_key_id'),
      secretAccessKey: value('aws_secret_access_key'),
    },
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  };
}

const rds = new RDSClient(emulatorClientConfig());
const sns = new SNSClient(emulatorClientConfig());

async function api(apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`);
  if (!response.ok) throw new Error(`GET ${apiPath} answered ${response.status}`);
  return response.json();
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
      '/rds/dashboard',
      '/rds/events',
      '/rds/event-subscriptions',
      '/rds/event-subscriptions/create',
      '/rds/recommendations',
      '/rds/certificate-update',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function seed() {
  log(`Seeding ${prefix}-*`);
  await sns.send(new CreateTopicCommand({ Name: names.topic }));
  await rds.send(
    new CreateDBInstanceCommand({
      DBInstanceIdentifier: names.instance,
      Engine: 'postgres',
      DBInstanceClass: 'db.t3.micro',
      AllocatedStorage: 20,
      MasterUsername: 'postgres',
      MasterUserPassword: PASSWORD,
    }),
  );
  await waitUntilDBInstanceAvailable(
    { client: rds, maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBInstanceIdentifier: names.instance },
  );
}

async function expectFlash(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}

/** Opens a Cloudscape select or multiselect by its label and clicks the options. */
async function choose(page, label, optionNames) {
  await page.getByRole('button', { name: label }).click();
  for (const optionName of optionNames) {
    const exact = typeof optionName === 'string';
    await page.getByRole('option', { name: optionName, exact }).first().click();
  }
  await page.keyboard.press('Escape');
}

async function countInstances() {
  let count = 0;
  let Marker;
  do {
    const page = await rds.send(new DescribeDBInstancesCommand({ MaxRecords: 100, Marker }));
    count += page.DBInstances?.length ?? 0;
    Marker = page.Marker;
  } while (Marker);
  return count;
}

async function checkDashboard(page) {
  // Other sessions create databases too, so the count is compared with a fresh one a few times
  for (let attempt = 1; attempt <= COUNT_ATTEMPTS; attempt += 1) {
    const expected = await countInstances();
    await openPage(
      page,
      `${BASE_URL}/rds/dashboard`,
      page.getByRole('link', { name: /^DB instances: \d+$/ }),
    );
    const shown = await page.getByRole('link', { name: /^DB instances: \d+$/ }).innerText();
    if (Number(shown) === expected && expected >= 1) {
      await page.getByRole('link', { name: /^Recent events: \d+$/ }).waitFor();
      await page.getByRole('button', { name: 'View service quota' }).click();
      const dialog = page.getByRole('dialog', { name: 'Service quotas' });
      await dialog.getByRole('row', { name: /^DBInstances / }).waitFor();
      await screenshot(page, 'dashboard-quotas');
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await screenshot(page, 'dashboard');
      log(`The dashboard counts ${expected} DB instances`);
      return;
    }
    if (attempt === COUNT_ATTEMPTS) {
      problems.push(`The dashboard shows ${shown} DB instances; the emulator has ${expected}`);
    }
  }
}

async function checkEvents(page) {
  await openPage(page, `${BASE_URL}/rds/events`, page.getByPlaceholder('Filter by event'));
  await page.getByPlaceholder('Filter by event').fill(names.instance);
  const row = page.getByRole('row').filter({ hasText: 'DB instance created' });
  await row.getByRole('link', { name: names.instance, exact: true }).waitFor();
  await row.getByText('Instances', { exact: true }).waitFor();
  await screenshot(page, 'events');
  log('Events lists the seeded instance creation with a link to it');
}

async function createSubscription(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/event-subscriptions/create`,
    page.getByRole('heading', { name: 'Create event subscription' }),
  );
  await page.getByRole('textbox', { name: 'Name' }).fill(names.subscription);
  await choose(page, /^ARN/, [new RegExp(`${names.topic}$`)]);
  await choose(page, /^Source type/, ['Instances']);
  await page.getByText('Select specific instances', { exact: true }).click();
  await choose(page, /^Specific instances/, [names.instance]);
  await page.getByText('Select specific event categories', { exact: true }).click();
  await choose(page, /^Specific event categories/, ['availability', 'notification']);
  await screenshot(page, 'create-event-subscription');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Successfully created event subscription ${names.subscription}.`);
  const row = page.getByRole('row').filter({ hasText: names.subscription });
  await row.getByText('Active', { exact: true }).waitFor();
  await row.getByText('Yes', { exact: true }).waitFor();
  await screenshot(page, 'event-subscriptions');

  const [stored] = (
    await rds.send(new DescribeEventSubscriptionsCommand({ SubscriptionName: names.subscription }))
  ).EventSubscriptionsList;
  if (
    stored?.SourceIdsList?.join() !== names.instance ||
    stored?.EventCategoriesList?.length !== 2
  ) {
    problems.push(`The created subscription holds ${JSON.stringify(stored)}`);
  }
  log('Created the event subscription through the UI');
}

async function editSubscription(page) {
  await page.getByRole('checkbox', { name: `Select ${names.subscription}` }).check();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { name: 'Edit event subscription' }).waitFor();
  await page.getByText('All event categories', { exact: true }).click();
  await page.getByRole('checkbox', { name: /Enable subscription/ }).uncheck();
  await screenshot(page, 'edit-event-subscription');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expectFlash(page, `Successfully modified event subscription ${names.subscription}.`);
  const row = page.getByRole('row').filter({ hasText: names.subscription });
  await row.getByText('No', { exact: true }).waitFor();

  const [stored] = (
    await rds.send(new DescribeEventSubscriptionsCommand({ SubscriptionName: names.subscription }))
  ).EventSubscriptionsList;
  if (stored?.Enabled !== false || (stored?.EventCategoriesList?.length ?? 0) !== 0) {
    problems.push(`The edited subscription holds ${JSON.stringify(stored)}`);
  }
  log('Edited the event subscription: all categories, disabled');
}

async function deleteSubscription(page) {
  await page.getByRole('checkbox', { name: `Select ${names.subscription}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete event subscription?' });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted event subscription ${names.subscription}.`);
  await page
    .getByRole('row')
    .filter({ hasText: names.subscription })
    .waitFor({ state: 'detached' });
  log('Deleted the event subscription through the UI');
}

async function checkRecommendations(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/recommendations`,
    page.getByRole('heading', { level: 1, name: /Recommendations/ }),
  );
  const filter = page.getByPlaceholder('Filter by text or property (example: Severity)');
  await filter.fill(names.instance);
  await filter.press('Enter');
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: names.instance, exact: true }) })
    .filter({ hasText: 'Deletion protection is turned off.' });
  await row.waitFor();
  await row.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'View details', exact: true }).click();
  await page.getByText('Recommended actions', { exact: true }).waitFor();
  await page.getByText('Turn on deletion protection', { exact: true }).first().waitFor();
  await screenshot(page, 'recommendations');
  log('Recommendations lists the seeded instance and opens its details');
}

async function rotateCertificate(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/certificate-update`,
    page.getByRole('heading', { level: 1, name: 'Certificate update' }),
  );
  await page.getByPlaceholder('Filter databases').fill(names.instance);
  await page.getByRole('radio', { name: `Select ${names.instance}` }).check();
  await page.getByRole('button', { name: 'Apply now', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Rotate certificate for ${names.instance}` });
  // A single select closes on its own; Escape would dismiss the dialog
  await dialog.getByRole('button', { name: /^Certificate authority/ }).click();
  await page.getByRole('option', { name: new RegExp(ROTATED_CA) }).click();
  await screenshot(page, 'rotate-certificate');
  await dialog.getByRole('button', { name: 'Apply now', exact: true }).click();
  await expectFlash(page, `Rotating the certificate of ${names.instance} to ${ROTATED_CA}.`);
  const row = page.getByRole('row').filter({ hasText: names.instance });
  // The list polls while the instance is modifying (the new CA shows as scheduled meanwhile)
  await row.getByText('Available', { exact: true }).waitFor();
  await row.getByText(ROTATED_CA, { exact: true }).waitFor();
  const [instance] = (
    await rds.send(new DescribeDBInstancesCommand({ DBInstanceIdentifier: names.instance }))
  ).DBInstances;
  if (instance?.CACertificateIdentifier !== ROTATED_CA) {
    problems.push(`The instance CA is ${instance?.CACertificateIdentifier}, not ${ROTATED_CA}`);
  }
  await screenshot(page, 'certificate-update');
  log(`Rotated the instance certificate to ${ROTATED_CA}`);
}

/** Removes everything this run or an earlier failed one left behind. */
async function cleanUp() {
  const leftovers = [];
  const subscriptions =
    (await rds.send(new DescribeEventSubscriptionsCommand({}))).EventSubscriptionsList ?? [];
  for (const subscription of subscriptions) {
    if (!subscription.CustSubscriptionId?.startsWith(NAME_PREFIX)) continue;
    leftovers.push(subscription.CustSubscriptionId);
    await rds
      .send(
        new DeleteEventSubscriptionCommand({ SubscriptionName: subscription.CustSubscriptionId }),
      )
      .catch(() => {});
  }
  const instances = (await rds.send(new DescribeDBInstancesCommand({}))).DBInstances ?? [];
  for (const instance of instances) {
    if (!instance.DBInstanceIdentifier?.startsWith(NAME_PREFIX)) continue;
    await rds
      .send(
        new DeleteDBInstanceCommand({
          DBInstanceIdentifier: instance.DBInstanceIdentifier,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch((error) => problems.push(`cleanup: ${error.message}`));
  }
  const topics = (await sns.send(new ListTopicsCommand({}))).Topics ?? [];
  for (const topic of topics) {
    if (!topic.TopicArn?.includes(`:${NAME_PREFIX}`)) continue;
    await sns.send(new DeleteTopicCommand({ TopicArn: topic.TopicArn })).catch(() => {});
  }
  const others = leftovers.filter((name) => name !== names.subscription);
  if (others.length > 0) log(`Swept leftover subscriptions: ${others.join(', ')}`);
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    await seed();
    await api('/rds/dashboard');
    const page = await browser.newPage({ viewport: VIEWPORT });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await checkDashboard(page);
    await checkEvents(page);
    await createSubscription(page);
    await editSubscription(page);
    await deleteSubscription(page);
    await checkRecommendations(page);
    await rotateCertificate(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp().catch((error) => problems.push(`cleanup failed: ${error.message}`));
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[rds-operations smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
