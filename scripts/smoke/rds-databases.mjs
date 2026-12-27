// Browser smoke test for the RDS databases area: the Databases list, the instance and cluster
// details with their tabs, the endpoint and connect commands, and Stop, Start, Reboot and Delete
// through the UI. Needs the API, the web dev server and the emulator running. It seeds a
// PostgreSQL instance, a MySQL instance and an Aurora PostgreSQL cluster with one writer through
// the RDS SDK and deletes everything it made at the end.
// Usage: node scripts/smoke/rds-databases.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  DeleteDBClusterCommand,
  DeleteDBClusterSnapshotCommand,
  DeleteDBInstanceAutomatedBackupCommand,
  DeleteDBInstanceCommand,
  DeleteDBSnapshotCommand,
  DescribeDBClustersCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBInstanceAutomatedBackupsCommand,
  DescribeDBInstancesCommand,
  DescribeDBSnapshotsCommand,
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
const PASSWORD = 'LcSmoke-Pass1';
// docker-compose.yml publishes the emulator's listener range on loopback
const [LISTENER_PORT_MIN, LISTENER_PORT_MAX] = (
  process.env.EMULATOR_LISTENER_PORT_RANGE ?? '9300-9396'
)
  .split('-')
  .map(Number);
const WAIT_SECONDS = 30;
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const CLEANUP_WAIT_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'rds-databases');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-rds-databases-smoke-${suffix}`;
const names = {
  postgres: `${prefix}-pg`,
  mysql: `${prefix}-my`,
  cluster: `${prefix}-apg`,
  writer: `${prefix}-apg-1`,
  stopSnapshot: `${prefix}-pg-stop`,
};

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[rds-databases smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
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

async function waitForInstance(id) {
  await waitUntilDBInstanceAvailable(
    { client: rds, maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBInstanceIdentifier: id },
  );
}

async function seed() {
  log(`Seeding ${prefix}-*`);
  const instance = {
    DBInstanceClass: 'db.t3.micro',
    AllocatedStorage: 20,
    MasterUserPassword: PASSWORD,
    BackupRetentionPeriod: 1,
  };
  await rds.send(
    new CreateDBInstanceCommand({
      ...instance,
      DBInstanceIdentifier: names.postgres,
      Engine: 'postgres',
      MasterUsername: 'postgres',
    }),
  );
  await rds.send(
    new CreateDBInstanceCommand({
      ...instance,
      DBInstanceIdentifier: names.mysql,
      Engine: 'mysql',
      MasterUsername: 'admin',
    }),
  );
  await rds.send(
    new CreateDBClusterCommand({
      DBClusterIdentifier: names.cluster,
      Engine: 'aurora-postgresql',
      MasterUsername: 'postgres',
      MasterUserPassword: PASSWORD,
      ServerlessV2ScalingConfiguration: { MinCapacity: 0.5, MaxCapacity: 2 },
    }),
  );
  await rds.send(
    new CreateDBInstanceCommand({
      DBInstanceIdentifier: names.writer,
      DBClusterIdentifier: names.cluster,
      Engine: 'aurora-postgresql',
      DBInstanceClass: 'db.serverless',
    }),
  );
  for (const id of [names.postgres, names.mysql, names.writer]) await waitForInstance(id);
}

function databaseLink(page, id) {
  return page.getByRole('link', { name: id, exact: true });
}

function databaseRow(page, id) {
  return page.getByRole('row').filter({ has: databaseLink(page, id) });
}

async function expectFlash(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}

function checkListenerPort(label, port) {
  if (!(port >= LISTENER_PORT_MIN && port <= LISTENER_PORT_MAX)) {
    problems.push(`${label} port ${port} is outside ${LISTENER_PORT_MIN}-${LISTENER_PORT_MAX}`);
  }
}

async function warmUp(page) {
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of [
      '/rds/databases',
      `/rds/databases/instances/${names.postgres}?tab=logs`,
      `/rds/databases/clusters/${names.cluster}`,
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function checkList(page) {
  await openPage(page, `${BASE_URL}/rds/databases`, databaseLink(page, names.writer));
  await databaseRow(page, names.cluster).getByText('Regional cluster').waitFor();
  await databaseRow(page, names.writer).getByText('Writer instance').waitFor();
  await databaseRow(page, names.writer).getByText('Serverless v2 (0.5 - 2 ACUs)').waitFor();
  await databaseRow(page, names.postgres).getByText('PostgreSQL', { exact: true }).waitFor();
  await databaseRow(page, names.mysql).getByText('MySQL Community').waitFor();
  await databaseRow(page, names.postgres)
    .getByText(/\d+ High/)
    .waitFor();
  await screenshot(page, 'databases-list');
  log('The list nests the writer under its cluster');
}

async function checkInstanceDetails(page) {
  const instancePath = `${BASE_URL}/rds/databases/instances/${names.postgres}`;
  await openPage(page, instancePath, page.getByRole('heading', { name: 'Summary' }));
  await page.getByText('127.0.0.1', { exact: true }).first().waitFor();
  // The second command is the one that verifies the certificate
  const command = await page
    .getByText(/^psql "host=127\.0\.0\.1 port=\d+/)
    .first()
    .innerText();
  const port = Number(/port=(\d+)/.exec(command)?.[1]);
  checkListenerPort('PostgreSQL endpoint', port);
  if (!command.includes('sslmode=require')) problems.push('The psql command lacks sslmode=require');
  await page.getByText(String(port), { exact: true }).first().waitFor();
  await screenshot(page, 'instance-connectivity');

  await page.getByRole('tab', { name: 'Logs & events' }).click();
  await page.getByText('DB instance created').waitFor();
  await page.getByRole('radio', { name: 'Select error/postgresql.log' }).check();
  await page.getByRole('button', { name: 'View', exact: true }).click();
  const logDialog = page.getByRole('dialog', { name: 'error/postgresql.log' });
  await logDialog.getByText(`DB instance ${names.postgres} created`).waitFor();
  await screenshot(page, 'instance-log');
  await logDialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('tab', { name: 'Configuration' }).click();
  await page.getByText('DB instance parameter group').waitFor();
  await page.getByRole('tab', { name: 'Maintenance & backups' }).click();
  await page.getByText('mon:08:00-mon:08:30 UTC (GMT)').waitFor();
  await page.getByText('No pending maintenance', { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByRole('button', { name: 'Manage tags' }).waitFor();
  await page.getByRole('tab', { name: 'Zero-ETL integrations' }).click();
  await page.getByText('No integrations', { exact: true }).waitFor();
  await screenshot(page, 'instance-zero-etl');
  await page.getByRole('tab', { name: 'Recommendations' }).click();
  await page.getByText('Encryption at rest is turned off.').first().waitFor();
  await screenshot(page, 'instance-recommendations');
  log(`PostgreSQL details show the endpoint 127.0.0.1:${port} and every tab`);

  await openPage(
    page,
    `${BASE_URL}/rds/databases/instances/${names.mysql}`,
    page.getByRole('heading', { name: 'Summary' }),
  );
  const mysqlCommand = await page.getByText(/^mysql -h 127\.0\.0\.1 -P \d+/).innerText();
  checkListenerPort('MySQL endpoint', Number(/-P (\d+)/.exec(mysqlCommand)?.[1]));
  log('MySQL details show the mysql command');
}

async function checkClusterDetails(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/databases/clusters/${names.cluster}`,
    page.getByRole('heading', { name: 'Summary' }),
  );
  const endpoints = page.getByRole('table', { name: /Endpoints/ });
  await endpoints.getByText('Writer', { exact: true }).waitFor();
  await endpoints.getByText('Reader', { exact: true }).waitFor();
  const writerRow = endpoints.getByRole('row').filter({ hasText: 'Writer' });
  // The endpoint name is the row header, so it is not among the row's cells
  const cells = await writerRow.getByRole('cell').allInnerTexts();
  checkListenerPort('Cluster writer endpoint', Number(cells.at(-1)));
  const endpointName = await writerRow.getByRole('rowheader').innerText();
  if (endpointName.trim() !== '127.0.0.1') {
    problems.push(`The cluster writer endpoint is not 127.0.0.1: ${endpointName}`);
  }
  await page
    .getByRole('table', { name: /DB instances/ })
    .getByRole('link', { name: names.writer })
    .waitFor();
  await screenshot(page, 'cluster-connectivity');
  await page.getByRole('button', { name: 'Actions' }).click();
  if ((await page.getByRole('menuitem', { name: 'Reboot' }).count()) > 0) {
    problems.push('The cluster offers Reboot');
  }
  await page.keyboard.press('Escape');
  log('Cluster details show the writer and reader endpoints');
}

async function runListAction(page, id, actionName) {
  await page.getByRole('radio', { name: `Select ${id}`, exact: true }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: actionName }).click();
}

async function waitForStatus(page, id, statusText) {
  await databaseRow(page, id).getByText(statusText, { exact: true }).waitFor();
}

async function stopAndStart(page) {
  await openPage(page, `${BASE_URL}/rds/databases`, databaseLink(page, names.postgres));
  await runListAction(page, names.postgres, 'Stop temporarily');
  const dialog = page.getByRole('dialog', { name: 'Stop DB instance temporarily?' });
  await dialog.getByRole('checkbox', { name: /Save a snapshot/ }).check();
  await dialog.getByRole('textbox', { name: 'Snapshot name' }).fill(names.stopSnapshot);
  await dialog.getByRole('checkbox', { name: /I acknowledge/ }).check();
  await screenshot(page, 'stop-dialog');
  await dialog.getByRole('button', { name: 'Stop temporarily' }).click();
  await expectFlash(page, `Stopping ${names.postgres}.`);
  await waitForStatus(page, names.postgres, 'Stopped');
  log('Stop temporarily stopped the instance');

  await runListAction(page, names.postgres, 'Start');
  await expectFlash(page, `Starting ${names.postgres}.`);
  await waitForStatus(page, names.postgres, 'Available');
  log('Start started it again');
}

async function reboot(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/databases/instances/${names.postgres}`,
    page.getByRole('heading', { name: 'Summary' }),
  );
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Reboot' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reboot DB instance?' });
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expectFlash(page, `Rebooting ${names.postgres}.`);
  await page.getByText('Available', { exact: true }).first().waitFor();
  log('Reboot rebooted the instance');
}

async function confirmDelete(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('checkbox', { name: /Create final snapshot/ }).uncheck();
  await dialog.getByRole('checkbox', { name: /I acknowledge/ }).check();
  await dialog.getByPlaceholder('delete me').fill('delete me');
  await screenshot(page, 'delete-dialog');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function deleteDatabases(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/databases/instances/${names.mysql}`,
    page.getByRole('heading', { name: 'Summary' }),
  );
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await confirmDelete(page, `Delete ${names.mysql} instance?`);
  await expectFlash(page, `Deleting ${names.mysql}.`);
  await page.getByRole('heading', { level: 1, name: /Databases/ }).waitFor();
  await databaseLink(page, names.mysql).waitFor({ state: 'detached' });
  log('Delete from the details page deleted the MySQL instance');

  await runListAction(page, names.cluster, 'Delete');
  await confirmDelete(page, `Delete ${names.cluster} cluster?`);
  await expectFlash(page, `Deleting ${names.cluster}.`);
  await databaseLink(page, names.writer).waitFor({ state: 'detached' });
  await databaseLink(page, names.cluster).waitFor({ state: 'detached' });
  await screenshot(page, 'after-deletes');
  log('Delete from the list deleted the cluster with its writer');
}

async function cleanUp() {
  const ignore = () => undefined;
  const mine = (id) => typeof id === 'string' && id.startsWith(prefix);
  const { DBInstances = [] } = await rds.send(new DescribeDBInstancesCommand({}));
  for (const instance of DBInstances.filter((item) => mine(item.DBInstanceIdentifier))) {
    if (instance.DBInstanceStatus === 'deleting') continue;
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
  const { DBClusters = [] } = await rds.send(new DescribeDBClustersCommand({}));
  for (const cluster of DBClusters.filter((item) => mine(item.DBClusterIdentifier))) {
    if (cluster.Status === 'deleting') continue;
    await rds
      .send(
        new DeleteDBClusterCommand({
          DBClusterIdentifier: cluster.DBClusterIdentifier,
          SkipFinalSnapshot: true,
        }),
      )
      .catch(ignore);
  }
  await new Promise((resolve) => setTimeout(resolve, CLEANUP_WAIT_MS));
  const { DBSnapshots = [] } = await rds.send(new DescribeDBSnapshotsCommand({}));
  for (const snapshot of DBSnapshots.filter((item) => mine(item.DBSnapshotIdentifier))) {
    await rds
      .send(new DeleteDBSnapshotCommand({ DBSnapshotIdentifier: snapshot.DBSnapshotIdentifier }))
      .catch(ignore);
  }
  const { DBClusterSnapshots = [] } = await rds.send(new DescribeDBClusterSnapshotsCommand({}));
  for (const snapshot of DBClusterSnapshots.filter((item) =>
    mine(item.DBClusterSnapshotIdentifier),
  )) {
    await rds
      .send(
        new DeleteDBClusterSnapshotCommand({
          DBClusterSnapshotIdentifier: snapshot.DBClusterSnapshotIdentifier,
        }),
      )
      .catch(ignore);
  }
  const { DBInstanceAutomatedBackups = [] } = await rds.send(
    new DescribeDBInstanceAutomatedBackupsCommand({}),
  );
  for (const backup of DBInstanceAutomatedBackups.filter(
    (item) => mine(item.DBInstanceIdentifier) && item.Status === 'retained',
  )) {
    await rds
      .send(new DeleteDBInstanceAutomatedBackupCommand({ DbiResourceId: backup.DbiResourceId }))
      .catch(ignore);
  }
  log(`Deleted the ${prefix}-* resources`);
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    await seed();
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await checkList(page);
    await checkInstanceDetails(page);
    await checkClusterDetails(page);
    await stopAndStart(page);
    await reboot(page);
    await deleteDatabases(page);
  } finally {
    await browser.close();
    await cleanUp();
  }
}

try {
  await run();
} catch (error) {
  problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  problems.push(...transientProblems);
}

if (problems.length > 0) {
  console.error(`[rds-databases smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
