// Browser smoke test for the RDS create area: Create database (PostgreSQL with an auto-generated
// password, MySQL with a typed password, Aurora PostgreSQL Serverless v2 with Secrets Manager
// and the RDS Data API), the "View connection details" modal each time, a raw TCP SSLRequest to
// the PostgreSQL endpoint, and Modify DB instance with "Apply immediately". Needs the API, the
// web dev server and the emulator running. Everything it makes is deleted through the SDK.
// Usage: node scripts/smoke/rds-create.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  DeleteDBClusterCommand,
  DeleteDBInstanceCommand,
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
const TYPED_PASSWORD = 'LcCreate-Smoke1';
// docker-compose.yml publishes the emulator's listener range on loopback
const [LISTENER_PORT_MIN, LISTENER_PORT_MAX] = (
  process.env.EMULATOR_LISTENER_PORT_RANGE ?? '9300-9396'
)
  .split('-')
  .map(Number);
const WAIT_SECONDS = 30;
const STEP_TIMEOUT_MS = 20_000;
const SOCKET_TIMEOUT_MS = 5000;
const SETTLE_MS = 1500;
const CLEANUP_WAIT_MS = 1500;
// PostgreSQL's SSLRequest: length 8, then the request code 80877103; "S" means TLS is offered
const POSTGRES_SSL_REQUEST = Buffer.from([0x00, 0x00, 0x00, 0x08, 0x04, 0xd2, 0x16, 0x2f]);
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'rds-create');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-rds-create-smoke-${suffix}`;
const names = {
  postgres: `${prefix}-pg`,
  mysql: `${prefix}-my`,
  cluster: `${prefix}-apg`,
};

const problems = [];
const transientProblems = [];
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[rds-create smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    transientProblems.push(problem);
    return;
  }
  problems.push(problem);
}

function readCredentials() {
  const text = readFileSync(path.join(emulatorDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) =>
    text
      .split(/\r?\n/)
      .find((line) => line.trim().startsWith(key))
      ?.split('=')[1]
      ?.trim();
  return {
    accessKeyId: value('aws_access_key_id'),
    secretAccessKey: value('aws_secret_access_key'),
  };
}

function createRdsClient() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return new RDSClient({
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  });
}

const rds = createRdsClient();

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

/** Resolves with the first byte the server answers to the request. */
function firstByte(host, port, request) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(SOCKET_TIMEOUT_MS, () => socket.destroy(new Error('socket timeout')));
    socket.once('connect', () => socket.write(request));
    socket.once('data', (data) => {
      socket.destroy();
      resolve(data.toString('latin1', 0, 1));
    });
    socket.once('error', reject);
  });
}

async function chooseOption(page, fieldLabel, optionName) {
  await page.getByRole('button', { name: fieldLabel }).first().click();
  await page.getByRole('option', { name: optionName }).first().click();
}

async function openCreatePage(page, engineLabel) {
  await openPage(
    page,
    `${BASE_URL}/rds/databases/create`,
    page.getByRole('heading', { level: 1, name: 'Create database' }),
  );
  await page.getByRole('radio', { name: engineLabel, exact: true }).check();
  await page.getByRole('radio', { name: /^Dev\/Test/ }).check();
  // Chosen when the list of classes has loaded
  await page.getByRole('button', { name: /^Instance type db\./ }).waitFor();
}

async function submitCreate(page, id) {
  await page.getByRole('button', { name: 'Create database', exact: true }).click();
  await page.waitForURL(`${BASE_URL}/rds/databases`);
  await page.getByText(new RegExp(`(Creating|Successfully created) database ${id}`)).waitFor();
}

/**
 * Opens "View connection details" and checks the endpoint is the dialable 127.0.0.1 with a
 * published listener port. Answers the port and the password the modal shows (null for
 * Secrets Manager, where it shows the secret ARN instead).
 */
async function readConnectionDetails(page, id, label) {
  await page.getByRole('button', { name: 'View connection details' }).first().click();
  const modal = page.getByRole('dialog', { name: `Connection details to your database ${id}` });
  await modal.waitFor();
  await modal.getByText('127.0.0.1', { exact: true }).waitFor();
  const port = Number(
    await modal
      .getByText(/^\d{4,5}$/)
      .first()
      .textContent(),
  );
  if (!(port >= LISTENER_PORT_MIN && port <= LISTENER_PORT_MAX)) {
    throw new Error(
      `${id}: the modal shows port ${port}, outside ${LISTENER_PORT_MIN}-${LISTENER_PORT_MAX}`,
    );
  }
  let password = null;
  const showPassword = modal.getByRole('checkbox', { name: 'Show password' });
  if (await showPassword.count()) {
    await showPassword.check();
    password = (await modal.locator('code, [class*="awsui_code"]').first().textContent())?.trim();
  } else {
    await modal.getByText(/^arn:aws:secretsmanager:/).waitFor();
  }
  await screenshot(page, `${label}-connection-details`);
  await modal.getByRole('button', { name: 'Close', exact: true }).click();
  log(`${id}: endpoint 127.0.0.1:${port}${password ? ', password shown once' : ', secret ARN'}`);
  return { port, password };
}

async function waitForInstance(id) {
  await waitUntilDBInstanceAvailable(
    { client: rds, maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBInstanceIdentifier: id },
  );
}

async function describeInstance(id) {
  const { DBInstances = [] } = await rds.send(
    new DescribeDBInstancesCommand({ DBInstanceIdentifier: id }),
  );
  return DBInstances[0];
}

async function createPostgres(page) {
  await openCreatePage(page, 'PostgreSQL');
  await page.getByRole('textbox', { name: 'DB instance identifier' }).fill(names.postgres);
  await page.getByRole('radio', { name: /^Self managed/ }).check();
  await page.getByRole('checkbox', { name: 'Auto generate password' }).check();
  await screenshot(page, 'create-postgres-form');
  await submitCreate(page, names.postgres);
  await screenshot(page, 'create-postgres-flash');
  const { port, password } = await readConnectionDetails(page, names.postgres, 'postgres');
  if (!password || password.length < 8) throw new Error('The generated password was not shown');
  const answer = await firstByte('127.0.0.1', port, POSTGRES_SSL_REQUEST);
  if (answer !== 'S') throw new Error(`The PostgreSQL endpoint answered "${answer}", not "S"`);
  log(`PostgreSQL endpoint 127.0.0.1:${port} answers the SSLRequest with "S"`);
  await waitForInstance(names.postgres);
}

async function createMysql(page) {
  await openCreatePage(page, 'MySQL');
  await page.getByText('MySQL Community', { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'DB instance identifier' }).fill(names.mysql);
  await page.getByRole('radio', { name: /^Self managed/ }).check();
  await page.getByLabel('Master password', { exact: true }).fill(TYPED_PASSWORD);
  await page.getByLabel('Confirm master password', { exact: true }).fill(TYPED_PASSWORD);
  await submitCreate(page, names.mysql);
  const { password } = await readConnectionDetails(page, names.mysql, 'mysql');
  if (password !== TYPED_PASSWORD) throw new Error('The modal did not show the typed password');
  const instance = await describeInstance(names.mysql);
  if (instance?.Engine !== 'mysql') throw new Error('The MySQL instance was not created');
}

async function createAuroraCluster(page) {
  await openCreatePage(page, 'Aurora (PostgreSQL Compatible)');
  await page.getByRole('radio', { name: /^Aurora serverless/ }).check();
  await page.getByRole('textbox', { name: 'DB cluster identifier' }).fill(names.cluster);
  await page.getByRole('checkbox', { name: 'Enable the RDS Data API' }).check();
  await screenshot(page, 'create-aurora-form');
  await submitCreate(page, names.cluster);
  await readConnectionDetails(page, names.cluster, 'aurora');
  const { DBClusters = [] } = await rds.send(
    new DescribeDBClustersCommand({ DBClusterIdentifier: names.cluster }),
  );
  const cluster = DBClusters[0];
  if (!cluster?.HttpEndpointEnabled) throw new Error('The cluster has no Data API endpoint');
  if (!cluster.MasterUserSecret?.SecretArn) throw new Error('The cluster has no managed secret');
  const writer = await describeInstance(`${names.cluster}-instance-1`);
  if (writer?.DBInstanceClass !== 'db.serverless') throw new Error('The writer is not serverless');
  log('Aurora PostgreSQL cluster has the Data API, a managed secret and a db.serverless writer');
}

async function modifyPostgres(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/databases/instances/${encodeURIComponent(names.postgres)}/modify`,
    page.getByRole('heading', { level: 1, name: `Modify DB instance: ${names.postgres}` }),
  );
  await chooseOption(page, /Instance type/, /^db\.t4g\.small/);
  await screenshot(page, 'modify-form');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('heading', { name: 'Summary of modifications' }).waitFor();
  await page.getByRole('cell', { name: 'db.t4g.small' }).waitFor();
  await page.getByRole('radio', { name: /^Apply immediately/ }).check();
  await screenshot(page, 'modify-summary');
  await page.getByRole('button', { name: 'Modify DB instance' }).click();
  await page.waitForURL(`**/rds/databases/instances/${encodeURIComponent(names.postgres)}`);
  await page.waitForTimeout(SETTLE_MS);
  await waitForInstance(names.postgres);
  const instance = await describeInstance(names.postgres);
  if (instance?.DBInstanceClass !== 'db.t4g.small') {
    throw new Error(`Modify left the class at ${instance?.DBInstanceClass}`);
  }
  log('Modify with Apply immediately changed the class to db.t4g.small');
}

async function cleanUp() {
  const ignore = () => undefined;
  const mine = (id) => typeof id === 'string' && id.startsWith(prefix);
  const { DBInstances = [] } = await rds.send(new DescribeDBInstancesCommand({}));
  for (const instance of DBInstances.filter((item) => mine(item.DBInstanceIdentifier))) {
    await rds
      .send(
        new DeleteDBInstanceCommand({
          DBInstanceIdentifier: instance.DBInstanceIdentifier,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch(ignore);
  }
  await new Promise((resolve) => setTimeout(resolve, CLEANUP_WAIT_MS));
  const { DBClusters = [] } = await rds.send(new DescribeDBClustersCommand({}));
  for (const cluster of DBClusters.filter((item) => mine(item.DBClusterIdentifier))) {
    await rds
      .send(
        new DeleteDBClusterCommand({
          DBClusterIdentifier: cluster.DBClusterIdentifier,
          SkipFinalSnapshot: true,
        }),
      )
      .catch(ignore);
  }
  log(`Deleted the ${prefix}-* resources`);
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    try {
      await createPostgres(page);
      await createMysql(page);
      await createAuroraCluster(page);
      await modifyPostgres(page);
    } catch (error) {
      await screenshot(page, 'failure');
      throw error;
    }
  } finally {
    await browser.close();
    await cleanUp();
  }
}

try {
  await run();
} catch (error) {
  problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
}

if (problems.length > 0) {
  console.error(`[rds-create smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
