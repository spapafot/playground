// Browser smoke test for the RDS connections area: the query editor, RDS Proxy, CloudWatch
// Database Insights and zero-ETL integrations. Needs the API, the web dev server and the
// emulator running. It checks the query editor's "No databases" dialog before seeding (when no
// other cluster has the Data API enabled), then seeds an Aurora PostgreSQL cluster with the
// Data API and a writer, a PostgreSQL instance and a secret through the SDK. Through the UI it
// connects the query editor with new credentials and runs statements, creates a proxy with a new
// role, waits for its target, dials the proxy endpoint, creates, renames and
// deletes another endpoint, modifies and deletes the proxy, opens
// Database Insights and creates and deletes a zero-ETL integration. Everything it made is
// deleted at the end.
// Usage: node scripts/smoke/rds-connections.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import {
  DeleteAliasCommand,
  DescribeKeyCommand,
  KMSClient,
  ScheduleKeyDeletionCommand,
} from '@aws-sdk/client-kms';
import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  DeleteDBClusterCommand,
  DeleteDBInstanceCommand,
  DeleteDBProxyCommand,
  DeleteIntegrationCommand,
  DescribeDBClustersCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import {
  CreateSecretCommand,
  DeleteSecretCommand,
  ListSecretsCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
const NAME_PREFIX = 'lc-rds-connections';
const PASSWORD = 'LcSmoke-Pass1';
const WAIT_SECONDS = 30;
const STEP_TIMEOUT_MS = 20_000;
const TARGET_WAIT_MS = 30_000;
const SETTLE_MS = 1500;
const CLEANUP_WAIT_MS = 1500;
// ScheduleKeyDeletion's shortest window: KMS keys cannot be deleted at once
const KEY_DELETION_DAYS = 7;
const SOCKET_TIMEOUT_MS = 5000;
const EDITOR_CHANGE_DELAY_MS = 600;
// PostgreSQL's SSLRequest: length 8, then the request code 80877103
const POSTGRES_SSL_REQUEST = Buffer.from([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);
const REDSHIFT_TARGET =
  'arn:aws:redshift-serverless:us-east-1:000000000000:namespace/00000000-0000-0000-0000-000000000000';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'rds-connections');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `${NAME_PREFIX}-${suffix}`;
const names = {
  cluster: `${prefix}-apg`,
  writer: `${prefix}-apg-1`,
  instance: `${prefix}-pg`,
  secret: `${prefix}-secret`,
  proxy: `${prefix}-px`,
  endpoint: `${prefix}-ep`,
  role: `${prefix}-role`,
  integration: `${prefix}-int`,
  keyAlias: `${prefix}-key`,
};

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let clusterResourceId = null;
// The API answers these while a page polls a resource it just deleted
const expectedApiErrors = [];

function log(message) {
  console.log(`[rds-connections smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (expectedApiErrors.some((pattern) => pattern.test(problem))) return;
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

function clientConfig() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return {
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  };
}

const rds = new RDSClient(clientConfig());
const secrets = new SecretsManagerClient(clientConfig());
const iam = new IAMClient(clientConfig());
const kms = new KMSClient(clientConfig());

async function api(apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`);
  if (!response.ok) throw new Error(`GET ${apiPath} answered ${response.status}`);
  return response.json();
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
      '/rds/query-editor',
      '/rds/proxies',
      '/rds/proxies/create',
      '/rds/database-insights',
      '/rds/zero-etl',
      '/rds/zero-etl/create',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

/** Opens a Cloudscape select or multiselect by its label and clicks the options. */
async function choose(page, label, optionNames, scope = page) {
  await scope.getByRole('button', { name: label }).click();
  for (const optionName of optionNames) {
    await page.getByRole('option', { name: optionName }).first().click();
  }
}

function firstByte(port) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.setTimeout(SOCKET_TIMEOUT_MS, () => socket.destroy(new Error('socket timeout')));
    socket.once('connect', () => socket.write(POSTGRES_SSL_REQUEST));
    socket.once('data', (data) => {
      socket.destroy();
      resolve(data.toString('latin1', 0, 1));
    });
    socket.once('error', reject);
  });
}

async function checkNoDatabasesDialog(page) {
  const { clusters } = await api('/rds/db-clusters');
  const supported = clusters.filter(
    (cluster) => cluster.engine.startsWith('aurora') && cluster.httpEndpointEnabled,
  );
  if (supported.length > 0) {
    log(`Skipping the "No databases" check: ${supported.length} cluster(s) have the Data API`);
    return;
  }
  log('Query editor: the "No databases that support query editor" dialog');
  const dialog = page.getByRole('dialog', { name: 'No databases that support query editor' });
  await openPage(page, `${BASE_URL}/rds/query-editor`, dialog);
  await dialog
    .getByText(
      'To use the query editor for a database, the database must have the Data API enabled.',
    )
    .waitFor();
  await dialog.getByRole('button', { name: 'Create database' }).waitFor();
  await screenshot(page, 'query-editor-no-databases');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
}

async function seed() {
  log('Seeding an Aurora PostgreSQL cluster with the Data API, a PostgreSQL instance and a secret');
  await rds.send(
    new CreateDBClusterCommand({
      DBClusterIdentifier: names.cluster,
      Engine: 'aurora-postgresql',
      MasterUsername: 'postgres',
      MasterUserPassword: PASSWORD,
      EnableHttpEndpoint: true,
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
  await secrets.send(
    new CreateSecretCommand({
      Name: names.secret,
      SecretString: JSON.stringify({ username: 'postgres', password: PASSWORD }),
    }),
  );
  for (const id of [names.writer, names.instance]) {
    await waitUntilDBInstanceAvailable(
      { client: rds, maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBInstanceIdentifier: id },
    );
  }
  const described = await rds.send(
    new DescribeDBClustersCommand({ DBClusterIdentifier: names.cluster }),
  );
  clusterResourceId = described.DBClusters?.[0]?.DbClusterResourceId ?? null;
}

async function setEditorText(page, sql) {
  await page.evaluate((text) => {
    const editor = globalThis.document.querySelector('.ace_editor')?.env?.editor;
    if (!editor) throw new Error('The query editor is not loaded');
    editor.setValue(text, 1);
  }, sql);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_CHANGE_DELAY_MS);
}

async function runQueries(page) {
  log('Query editor: connect with new credentials and run statements');
  const dialog = page.getByRole('dialog', { name: 'Connect to database' });
  await openPage(page, `${BASE_URL}/rds/query-editor`, dialog);
  await choose(page, /Database instance or cluster/, [new RegExp(names.cluster)], dialog);
  await dialog.getByLabel('Enter database password').fill(PASSWORD);
  await screenshot(page, 'query-editor-connect');
  await dialog.getByRole('button', { name: 'Connect to database' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText(`Connected to ${names.cluster}`).waitFor();
  await page.locator('.ace_editor').waitFor();

  await setEditorText(page, 'select 1 as one;');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByText('1 row returned').first().waitFor();

  await setEditorText(page, 'select 1 as one;\n-- the second statement\nselect 2 as two;');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByRole('tab', { name: 'Result set 2' }).waitFor();
  const statements = page.getByRole('table', { name: 'Statements' });
  const successCount = await statements.getByText('Success').count();
  if (successCount !== 2) problems.push(`expected 2 successful statements, saw ${successCount}`);
  await page.getByRole('tab', { name: 'Result set 2' }).click();
  await page.getByRole('columnheader', { name: 'two' }).waitFor();
  await screenshot(page, 'query-editor-results');
}

async function createProxy(page) {
  log('Proxies: create a proxy for the PostgreSQL instance with a new role');
  await openPage(
    page,
    `${BASE_URL}/rds/proxies/create`,
    page.getByRole('heading', { name: 'Create proxy' }),
  );
  await page.getByRole('textbox', { name: /Proxy identifier/ }).fill(names.proxy);
  await choose(page, /^Database/, [new RegExp(names.instance)]);
  await choose(page, /Secrets Manager secrets/, [new RegExp(names.secret)]);
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Service role name' }).fill(names.role);
  await screenshot(page, 'proxy-create');
  await page.getByRole('button', { name: 'Create proxy', exact: true }).click();
  await page.getByText(`Successfully created proxy ${names.proxy}.`).waitFor();
  await page.getByRole('link', { name: names.proxy }).first().waitFor();
  await screenshot(page, 'proxies-list');
}

async function checkProxy(page) {
  log('Proxies: wait for the target and dial the proxy endpoint');
  await openPage(
    page,
    `${BASE_URL}/rds/proxies/${names.proxy}`,
    page.getByRole('heading', { name: names.proxy, level: 1 }),
  );
  const targets = page.getByRole('table', { name: 'Targets' });
  await targets.getByText('Available', { exact: true }).waitFor({ timeout: TARGET_WAIT_MS });
  await screenshot(page, 'proxy-details');
  const { proxy } = await api(`/rds/proxies/${names.proxy}`);
  if (proxy.endpoint?.address !== '127.0.0.1') {
    problems.push(`proxy endpoint host is ${proxy.endpoint?.address}`);
  }
  const answer = await firstByte(proxy.endpoint?.port ?? 0);
  if (answer !== 'S') problems.push(`the proxy answered the SSLRequest with "${answer}"`);
}

async function checkProxyEndpoint(page) {
  log('Proxies: create, rename and delete a proxy endpoint');
  await openPage(
    page,
    `${BASE_URL}/rds/proxies/${names.proxy}/endpoints/create`,
    page.getByRole('heading', { name: 'Create proxy endpoint' }),
  );
  await page.getByRole('textbox', { name: 'Proxy endpoint name' }).fill(names.endpoint);
  // A DB instance has no reader, which the page knows once the targets of the proxy have loaded
  await page.getByRole('radio', { name: /^Read only/, disabled: true }).waitFor();
  await screenshot(page, 'proxy-endpoint-create');
  await page.getByRole('button', { name: 'Create proxy endpoint', exact: true }).click();
  await page.getByText(`Successfully created proxy endpoint ${names.endpoint}.`).waitFor();
  await page.getByRole('link', { name: names.endpoint }).click();
  await page.getByRole('heading', { name: names.endpoint, level: 1 }).waitFor();
  await page.getByText('Available', { exact: true }).waitFor();
  await screenshot(page, 'proxy-endpoint-details');
  const path = `/rds/proxies/${names.proxy}/endpoints/${names.endpoint}`;
  const { endpoint } = await api(path);
  const answer = await firstByte(endpoint.endpoint?.port ?? 0);
  if (answer !== 'S') problems.push(`the proxy endpoint answered the SSLRequest with "${answer}"`);

  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('textbox', { name: 'Proxy endpoint name' }).fill(`${names.endpoint}-b`);
  await screenshot(page, 'proxy-endpoint-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('heading', { name: `${names.endpoint}-b`, level: 1 }).waitFor();
  await page.getByText('Available', { exact: true }).waitFor();

  expectedApiErrors.push(new RegExp(`/endpoints/${names.endpoint}.* -> 404`));
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('delete me');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.getByText(`Successfully deleted proxy endpoint ${names.endpoint}-b.`).waitFor();
  await screenshot(page, 'proxy-endpoints-list');
}

async function modifyProxy(page) {
  log('Proxies: modify the idle timeout and the pool');
  await openPage(
    page,
    `${BASE_URL}/rds/proxies/${names.proxy}/edit`,
    page.getByRole('heading', { name: `Modify proxy: ${names.proxy}` }),
  );
  await page.getByRole('spinbutton', { name: 'Idle client connection timeout minutes' }).fill('15');
  await page.getByRole('spinbutton', { name: /Connection pool maximum connections/ }).fill('80');
  await page.getByRole('button', { name: 'Modify proxy' }).click();
  await page.getByText(`Successfully modified proxy ${names.proxy}.`).waitFor();
  const { proxy } = await api(`/rds/proxies/${names.proxy}`);
  if (proxy.idleClientTimeout !== 900) {
    problems.push(`expected an idle timeout of 900 s, saw ${proxy.idleClientTimeout}`);
  }
  const { targetGroups } = await api(`/rds/proxies/${names.proxy}/target-groups`);
  if (targetGroups[0]?.maxConnectionsPercent !== 80) {
    problems.push(
      `expected 80% maximum connections, saw ${targetGroups[0]?.maxConnectionsPercent}`,
    );
  }
}

async function deleteProxy(page) {
  log('Proxies: delete the proxy');
  expectedApiErrors.push(new RegExp(`/proxies/${names.proxy}.* -> 404`));
  await page.getByRole('heading', { name: names.proxy, level: 1 }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${names.proxy}?` });
  await dialog.getByRole('textbox').fill('delete me');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.getByText(`Successfully deleted proxy ${names.proxy}.`).waitFor();
}

async function openInsights(page) {
  log('Database Insights: the DB load of the PostgreSQL instance');
  await openPage(
    page,
    `${BASE_URL}/rds/database-insights`,
    page.getByRole('heading', { name: 'Database Insights' }),
  );
  await page.getByRole('radio', { name: `Select ${names.instance}` }).click();
  await page.getByRole('heading', { name: names.instance }).waitFor();
  await page.getByText('Average active sessions').first().waitFor();
  await page.getByRole('tab', { name: 'Top waits' }).click();
  await screenshot(page, 'database-insights');
}

async function createAndDeleteIntegration(page) {
  log('Zero-ETL: create and delete an integration from the Aurora cluster');
  await openPage(
    page,
    `${BASE_URL}/rds/zero-etl/create`,
    page.getByRole('heading', { name: 'Create zero-ETL integration' }),
  );
  await page.getByRole('textbox', { name: /Integration name/ }).fill(names.integration);
  await choose(page, /Source database/, [new RegExp(names.cluster)]);
  await page.getByRole('textbox', { name: /Target data warehouse ARN/ }).fill(REDSHIFT_TARGET);
  await page.getByRole('checkbox', { name: /Customize encryption settings/ }).check();
  await page.getByRole('button', { name: 'Create an AWS KMS key' }).click();
  const keyDialog = page.getByRole('dialog', { name: 'Create an AWS KMS key' });
  await keyDialog.getByRole('textbox', { name: 'Alias' }).fill(names.keyAlias);
  // Enter creates the key, and must not send the form under the dialog
  await keyDialog.getByRole('textbox', { name: 'Alias' }).press('Enter');
  await keyDialog.waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: /^AWS KMS key/ })
    .filter({ hasText: names.keyAlias })
    .waitFor();
  await page.getByRole('button', { name: 'Add encryption context' }).click();
  await page.getByPlaceholder('Enter key').fill('Department');
  await page.getByPlaceholder('Enter value').fill('Analytics');
  await screenshot(page, 'zero-etl-create');
  await page.getByRole('button', { name: 'Create zero-ETL integration', exact: true }).click();
  await page.getByText(`Successfully created zero-ETL integration ${names.integration}.`).waitFor();
  const row = page.getByRole('row', { name: new RegExp(names.integration) });
  await row.getByText('Active', { exact: true }).waitFor();
  await screenshot(page, 'zero-etl-list');
  await page.getByRole('link', { name: names.integration, exact: true }).click();
  await page.getByText('Department: Analytics').waitFor();
  await screenshot(page, 'zero-etl-details');
  await page.goBack();
  await page.getByRole('radio', { name: `Select ${names.integration}` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete zero-ETL integration?' });
  await dialog.getByRole('textbox').fill('confirm');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.getByText(`Successfully deleted zero-ETL integration ${names.integration}.`).waitFor();
}

async function cleanUp() {
  log('Cleaning up');
  const ignore = () => undefined;
  await rds.send(new DeleteDBProxyCommand({ DBProxyName: names.proxy })).catch(ignore);
  await rds
    .send(new DeleteIntegrationCommand({ IntegrationIdentifier: names.integration }))
    .catch(ignore);
  const aliasName = `alias/${names.keyAlias}`;
  const key = await kms.send(new DescribeKeyCommand({ KeyId: aliasName })).catch(ignore);
  if (key) {
    await kms.send(new DeleteAliasCommand({ AliasName: aliasName })).catch(ignore);
    await kms
      .send(
        new ScheduleKeyDeletionCommand({
          KeyId: key.KeyMetadata.KeyId,
          PendingWindowInDays: KEY_DELETION_DAYS,
        }),
      )
      .catch(ignore);
  }
  const policies = await iam
    .send(new ListRolePoliciesCommand({ RoleName: names.role }))
    .catch(() => ({ PolicyNames: [] }));
  for (const policyName of policies.PolicyNames ?? []) {
    await iam
      .send(new DeleteRolePolicyCommand({ RoleName: names.role, PolicyName: policyName }))
      .catch(ignore);
  }
  await iam.send(new DeleteRoleCommand({ RoleName: names.role })).catch(ignore);
  const listed = await secrets.send(new ListSecretsCommand({ MaxResults: 100 }));
  for (const secret of listed.SecretList ?? []) {
    const isQueryEditorSecret =
      clusterResourceId !== null &&
      secret.Name?.startsWith(`rds-db-credentials/${clusterResourceId}/`);
    if (secret.Name === names.secret || isQueryEditorSecret) {
      await secrets
        .send(new DeleteSecretCommand({ SecretId: secret.ARN, ForceDeleteWithoutRecovery: true }))
        .catch(ignore);
    }
  }
  for (const id of [names.writer, names.instance]) {
    await rds
      .send(
        new DeleteDBInstanceCommand({
          DBInstanceIdentifier: id,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch(ignore);
  }
  // The cluster refuses deletion until its members are deleting
  await new Promise((resolve) => setTimeout(resolve, CLEANUP_WAIT_MS));
  await rds
    .send(
      new DeleteDBClusterCommand({ DBClusterIdentifier: names.cluster, SkipFinalSnapshot: true }),
    )
    .catch((error) => problems.push(`cluster cleanup failed: ${error.message}`));
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await checkNoDatabasesDialog(page);
    await seed();
    await runQueries(page);
    await createProxy(page);
    await checkProxy(page);
    await checkProxyEndpoint(page);
    await modifyProxy(page);
    await checkProxy(page);
    await deleteProxy(page);
    await openInsights(page);
    await createAndDeleteIntegration(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp().catch((error) => problems.push(`cleanup failed: ${error.message}`));
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[rds-connections smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
