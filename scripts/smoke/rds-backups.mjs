// Browser smoke test for the RDS backups area: Take snapshot (from the Snapshots page and from a
// preselected link), the System tab, the snapshot details with tags, Copy snapshot, Migrate
// snapshot to an Aurora cluster, Upgrade snapshot, Export to Amazon S3 with a role and a KMS key
// created through the form, Exports in Amazon S3, Automated backups (Current Region, and deleting
// a retained backup) and deleting snapshots. Needs the API, the web dev
// server and the emulator running. It seeds two PostgreSQL instances, an Aurora PostgreSQL
// cluster and an S3 bucket through the SDK and deletes everything it made at the end. Export
// tasks cannot be deleted and KMS keys only scheduled for deletion; both are listed at the end.
// Usage: node scripts/smoke/rds-backups.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
  ListRolesCommand,
} from '@aws-sdk/client-iam';
import {
  DeleteAliasCommand,
  KMSClient,
  ListAliasesCommand,
  ScheduleKeyDeletionCommand,
} from '@aws-sdk/client-kms';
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
  DescribeDBEngineVersionsCommand,
  DescribeDBInstanceAutomatedBackupsCommand,
  DescribeDBInstancesCommand,
  DescribeDBSnapshotsCommand,
  DescribeExportTasksCommand,
  RDSClient,
  waitUntilDBClusterAvailable,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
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
const REQUESTED_PORT = 5433;
const WAIT_SECONDS = 30;
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const CLEANUP_WAIT_MS = 1500;
// ScheduleKeyDeletion's shortest window: KMS keys cannot be deleted at once
const KEY_DELETION_DAYS = 7;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'rds-backups');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-rds-backups-smoke-${suffix}`;
const names = {
  postgres: `${prefix}-pg`,
  retained: `${prefix}-retain`,
  cluster: `${prefix}-apg`,
  bucket: `${prefix}-bucket`,
  snapshot: `${prefix}-snap`,
  clusterSnapshot: `${prefix}-clsnap`,
  copy: `${prefix}-copy`,
  migrated: `${prefix}-mig`,
  exportTask: `${prefix}-x`,
  role: `${prefix}-role`,
  keyAlias: `${prefix}-key`,
};
const EXPORT_PREFIX = 'exports';

const problems = [];
const transientProblems = [];
const leftovers = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[rds-backups smoke] ${message}`);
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

function clientConfig() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return {
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
  };
}

const rds = new RDSClient({ ...clientConfig(), disableHostPrefix: true });
const s3 = new S3Client({ ...clientConfig(), forcePathStyle: true });
const iam = new IAMClient(clientConfig());
const kms = new KMSClient(clientConfig());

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

async function engineVersions(engine) {
  const { DBEngineVersions = [] } = await rds.send(
    new DescribeDBEngineVersionsCommand({ Engine: engine }),
  );
  return DBEngineVersions;
}

/** The newest version whose snapshots can be upgraded and also migrated to Aurora. */
async function upgradableVersion() {
  const auroraVersions = new Set(
    (await engineVersions('aurora-postgresql')).map(({ EngineVersion }) => EngineVersion),
  );
  return (await engineVersions('postgres')).findLast(
    ({ EngineVersion, ValidUpgradeTarget }) =>
      ValidUpgradeTarget?.length && auroraVersions.has(EngineVersion),
  )?.EngineVersion;
}

async function seed() {
  log(`Seeding ${prefix}-*`);
  const instance = {
    Engine: 'postgres',
    DBInstanceClass: 'db.t3.micro',
    AllocatedStorage: 20,
    MasterUsername: 'postgres',
    MasterUserPassword: PASSWORD,
    BackupRetentionPeriod: 1,
  };
  await rds.send(
    new CreateDBInstanceCommand({
      ...instance,
      DBInstanceIdentifier: names.postgres,
      EngineVersion: await upgradableVersion(),
      Port: REQUESTED_PORT,
    }),
  );
  await rds.send(
    new CreateDBInstanceCommand({ ...instance, DBInstanceIdentifier: names.retained }),
  );
  await rds.send(
    new CreateDBClusterCommand({
      DBClusterIdentifier: names.cluster,
      Engine: 'aurora-postgresql',
      MasterUsername: 'postgres',
      MasterUserPassword: PASSWORD,
      BackupRetentionPeriod: 1,
    }),
  );
  await s3.send(new CreateBucketCommand({ Bucket: names.bucket }));
  for (const id of [names.postgres, names.retained]) {
    await waitUntilDBInstanceAvailable(
      { client: rds, maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBInstanceIdentifier: id },
    );
  }
  await waitUntilDBClusterAvailable(
    { client: rds, maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBClusterIdentifier: names.cluster },
  );
}

async function warmUp(page) {
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of [
      '/rds/snapshots',
      '/rds/snapshots/create',
      '/rds/exports',
      '/rds/automated-backups',
      `/rds/snapshots/instances/${names.postgres}-none`,
      `/rds/snapshots/instances/${names.postgres}-none/copy`,
      `/rds/snapshots/instances/${names.postgres}-none/export`,
      `/rds/snapshots/instances/${names.postgres}-none/migrate`,
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

function snapshotRow(page, id) {
  return page.getByRole('row').filter({ has: page.getByRole('link', { name: id, exact: true }) });
}

async function expectFlash(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}

async function chooseOption(page, selectName, optionName) {
  await page.getByRole('button', { name: selectName }).click();
  await page.getByRole('option', { name: optionName }).click();
}

async function takeSnapshots(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/snapshots`,
    page.getByRole('heading', { name: /Manual snapshots/ }),
  );
  await screenshot(page, 'snapshots-before');
  await page.getByRole('button', { name: 'Take snapshot' }).click();
  await page.getByRole('heading', { name: 'Take DB Snapshot' }).waitFor();
  await chooseOption(page, /^DB instance/, new RegExp(names.postgres));
  await page.getByRole('textbox', { name: 'Snapshot name' }).fill(names.snapshot);
  await screenshot(page, 'take-snapshot');
  await page.getByRole('button', { name: 'Take snapshot' }).click();
  await expectFlash(page, `Successfully started creating snapshot ${names.snapshot}.`);
  await snapshotRow(page, names.snapshot).getByText('Available', { exact: true }).waitFor();
  log('Take snapshot from the Snapshots page created an instance snapshot');

  await openPage(
    page,
    `${BASE_URL}/rds/snapshots/create?cluster=${names.cluster}`,
    page.getByRole('heading', { name: 'Take DB Snapshot' }),
  );
  await page
    .getByRole('button', { name: /^DB cluster/ })
    .filter({ hasText: names.cluster })
    .waitFor();
  await page.getByRole('textbox', { name: 'Snapshot name' }).fill(names.clusterSnapshot);
  await page.getByRole('button', { name: 'Take snapshot' }).click();
  await expectFlash(page, `Successfully started creating snapshot ${names.clusterSnapshot}.`);
  await snapshotRow(page, names.clusterSnapshot).getByText('Available', { exact: true }).waitFor();
  await screenshot(page, 'snapshots-list');
  log('The preselected link took a cluster snapshot');
}

/** The snapshots that RDS takes itself: they can be copied and restored, but not deleted. */
async function checkSystemSnapshots(page) {
  await page.getByRole('tab', { name: 'System' }).click();
  const link = page.getByRole('link', { name: new RegExp(`^rds:${names.postgres}-`) });
  await link.waitFor();
  const snapshotId = await link.textContent();
  await page.getByRole('checkbox', { name: `Select ${snapshotId}`, exact: true }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.locator('[aria-disabled="true"]', { hasText: 'Delete snapshot' }).waitFor();
  await screenshot(page, 'system-snapshots');
  await page.getByRole('menuitem', { name: 'Restore snapshot' }).click();
  await page.getByRole('heading', { name: 'Restore snapshot', level: 1 }).waitFor();
  await page.getByText(snapshotId, { exact: true }).first().waitFor();
  log('The System tab lists the snapshot that RDS took, with Restore and without Delete');
}

async function checkDetailsAndTags(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/snapshots`,
    page.getByRole('link', { name: names.snapshot, exact: true }),
  );
  await page.getByRole('link', { name: names.snapshot, exact: true }).click();
  await page.getByRole('heading', { name: 'Details' }).waitFor();
  await page.getByText(String(REQUESTED_PORT), { exact: true }).waitFor();
  await page.getByText(`snapshot:${names.snapshot}`, { exact: false }).first().waitFor();
  await page.getByRole('link', { name: names.postgres, exact: true }).waitFor();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByRole('textbox').first().fill('team');
  await dialog.getByRole('textbox').nth(1).fill('backups');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Successfully updated the tags of ${names.snapshot}.`);
  await page.getByRole('cell', { name: 'backups', exact: true }).waitFor();
  await screenshot(page, 'snapshot-details');
  log(`The snapshot page shows port ${REQUESTED_PORT}, the source link and the new tag`);
}

async function copySnapshot(page) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Copy snapshot' }).click();
  await page.getByRole('heading', { name: 'Copy snapshot', level: 1 }).waitFor();
  await page.getByRole('textbox', { name: 'New DB snapshot identifier' }).fill(names.copy);
  await page.getByRole('checkbox', { name: /Copy tags/ }).check();
  await screenshot(page, 'copy-snapshot');
  await page.getByRole('button', { name: 'Copy snapshot' }).click();
  await expectFlash(page, `Successfully started copying ${names.snapshot} to ${names.copy}.`);
  await snapshotRow(page, names.copy).getByText('Available', { exact: true }).waitFor();
  log('Copy snapshot made a copy');
}

/** The migrated cluster is encrypted, with the version that the form preselects. */
async function migrateSnapshot(page) {
  await page.getByRole('checkbox', { name: `Select ${names.snapshot}`, exact: true }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Migrate snapshot' }).click();
  await page.getByRole('heading', { name: 'Migrate database', level: 1 }).waitFor();
  await page.getByRole('textbox', { name: 'DB cluster identifier' }).fill(names.migrated);
  await page.getByRole('checkbox', { name: /^Enable encryption/ }).check();
  await page
    .getByRole('button', { name: /^AWS KMS key/ })
    .filter({ hasText: 'aws/rds' })
    .waitFor();
  await page
    .getByRole('button', { name: /^Instance type/ })
    .filter({ hasText: 'db.' })
    .waitFor();
  await screenshot(page, 'migrate-snapshot');
  await page.getByRole('button', { name: 'Migrate', exact: true }).click();
  await expectFlash(
    page,
    `Successfully started migrating ${names.snapshot} to DB cluster ${names.migrated}.`,
  );
  await page.getByRole('heading', { name: names.migrated, level: 1 }).waitFor();
  await screenshot(page, 'migrated-cluster');
  const { DBClusters = [] } = await rds.send(
    new DescribeDBClustersCommand({ DBClusterIdentifier: names.migrated }),
  );
  if (DBClusters[0]?.Engine !== 'aurora-postgresql' || !DBClusters[0].StorageEncrypted) {
    throw new Error(`${names.migrated} is not an encrypted Aurora PostgreSQL cluster`);
  }
  await openPage(
    page,
    `${BASE_URL}/rds/snapshots`,
    page.getByRole('link', { name: names.copy, exact: true }),
  );
  log('Migrate snapshot made an encrypted Aurora cluster');
}

async function upgradeSnapshot(page) {
  await page.getByRole('link', { name: names.copy, exact: true }).click();
  await page.getByRole('heading', { name: names.copy, level: 1 }).waitFor();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Upgrade snapshot' }).click();
  await page.getByRole('heading', { name: 'Upgrade snapshot', level: 1 }).waitFor();
  await page.getByRole('button', { name: /^New engine version/ }).click();
  await page.getByRole('option').first().click();
  await screenshot(page, 'upgrade-snapshot');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Successfully started upgrading ${names.copy} to`);
  await page.getByText('Available', { exact: true }).first().waitFor();
  log('Upgrade snapshot moved the copy to a newer engine version');
}

async function exportSnapshot(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/snapshots`,
    page.getByRole('link', { name: names.snapshot, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${names.snapshot}`, exact: true }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Export to Amazon S3' }).click();
  await page.getByRole('heading', { name: 'Export to Amazon S3', level: 1 }).waitFor();
  await page.getByRole('textbox', { name: 'Export identifier' }).fill(names.exportTask);
  await page.getByRole('button', { name: 'Browse S3' }).click();
  const browser = page.getByRole('dialog', { name: 'Choose an S3 bucket' });
  await browser.getByRole('radio', { name: names.bucket }).check();
  await browser.getByRole('button', { name: 'Choose' }).click();
  const bucketField = page.getByRole('textbox', { name: 'S3 bucket' });
  await bucketField.fill(`s3://${names.bucket}/${EXPORT_PREFIX}/`);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(names.role);
  await page.getByRole('button', { name: 'Create an AWS KMS key' }).click();
  const keyDialog = page.getByRole('dialog', { name: 'Create an AWS KMS key' });
  await keyDialog.getByRole('textbox', { name: 'Alias' }).fill(names.keyAlias);
  await keyDialog.getByRole('button', { name: 'Create key' }).click();
  await page
    .getByRole('button', { name: /^AWS KMS key/ })
    .filter({ hasText: names.keyAlias })
    .waitFor();
  await screenshot(page, 'export-form');
  await page.getByRole('button', { name: 'Export to Amazon S3' }).click();
  await expectFlash(page, `Successfully started export task ${names.exportTask}.`);
  await page.getByRole('heading', { name: /Exports In Amazon S3/ }).waitFor();
  const row = page.getByRole('row').filter({ hasText: names.exportTask });
  await row.getByText('Complete', { exact: true }).waitFor();
  await screenshot(page, 'exports');
  const listed = await s3.send(
    new ListObjectsV2Command({
      Bucket: names.bucket,
      Prefix: `${EXPORT_PREFIX}/${names.exportTask}/`,
    }),
  );
  const keys = (listed.Contents ?? []).map((object) => object.Key);
  if (!keys.includes(`${EXPORT_PREFIX}/${names.exportTask}/export_info_${names.exportTask}.json`)) {
    problems.push(`The export wrote no export_info file: ${keys.join(', ') || 'no objects'}`);
  }
  log(`The export completed and wrote ${keys.length} file(s) under ${EXPORT_PREFIX}/`);
  await row.getByRole('link', { name: names.bucket, exact: true }).click();
  await page.getByText(`export_info_${names.exportTask}.json`, { exact: false }).first().waitFor();
  await screenshot(page, 'export-in-s3');
  log("The S3 bucket link opens the export's folder");
}

async function automatedBackups(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/automated-backups`,
    page.getByRole('link', { name: names.postgres, exact: true }),
  );
  await page.getByRole('link', { name: names.cluster, exact: true }).waitFor();
  await screenshot(page, 'automated-backups-current');
  log('Current Region lists the instance and cluster backups');
  await rds.send(
    new DeleteDBInstanceCommand({
      DBInstanceIdentifier: names.retained,
      SkipFinalSnapshot: true,
      DeleteAutomatedBackups: false,
    }),
  );
  await page.waitForTimeout(SETTLE_MS);
  await openPage(
    page,
    `${BASE_URL}/rds/automated-backups?tab=retained`,
    page.getByRole('radio', { name: `Select ${names.retained}`, exact: true }),
  );
  await screenshot(page, 'automated-backups-retained');
  await page.getByRole('radio', { name: `Select ${names.retained}`, exact: true }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete automated backups?' });
  await dialog.getByPlaceholder('delete me').fill('delete me');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted the automated backups of ${names.retained}.`);
  await page
    .getByText('No retained backups found')
    .or(page.getByText(names.retained))
    .first()
    .waitFor();
  await page
    .getByRole('radio', { name: `Select ${names.retained}`, exact: true })
    .waitFor({ state: 'detached' });
  log('Delete removed the retained backup of the deleted instance');
}

async function deleteSnapshots(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/snapshots`,
    page.getByRole('link', { name: names.copy, exact: true }),
  );
  for (const id of [names.snapshot, names.copy, names.clusterSnapshot]) {
    await page.getByRole('checkbox', { name: `Select ${id}`, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete snapshot' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 3 snapshots?' });
  await dialog.getByPlaceholder('delete me').fill('delete me');
  await screenshot(page, 'delete-snapshots');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Successfully deleted 3 snapshots.');
  for (const id of [names.snapshot, names.copy, names.clusterSnapshot]) {
    await page.getByRole('link', { name: id, exact: true }).waitFor({ state: 'detached' });
  }
  log('Delete snapshot deleted the three snapshots');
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
          DeleteAutomatedBackups: true,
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
  const { Buckets = [] } = await s3.send(new ListBucketsCommand({}));
  for (const bucket of Buckets.filter((item) => mine(item.Name))) {
    const { Contents = [] } = await s3.send(new ListObjectsV2Command({ Bucket: bucket.Name }));
    if (Contents.length > 0) {
      await s3
        .send(
          new DeleteObjectsCommand({
            Bucket: bucket.Name,
            Delete: { Objects: Contents.map((object) => ({ Key: object.Key })) },
          }),
        )
        .catch(ignore);
    }
    await s3.send(new DeleteBucketCommand({ Bucket: bucket.Name })).catch(ignore);
  }
  const { Roles = [] } = await iam.send(new ListRolesCommand({}));
  for (const role of Roles.filter((item) => mine(item.RoleName))) {
    const { PolicyNames = [] } = await iam.send(
      new ListRolePoliciesCommand({ RoleName: role.RoleName }),
    );
    for (const policyName of PolicyNames) {
      await iam
        .send(new DeleteRolePolicyCommand({ RoleName: role.RoleName, PolicyName: policyName }))
        .catch(ignore);
    }
    await iam.send(new DeleteRoleCommand({ RoleName: role.RoleName })).catch(ignore);
  }
  const { Aliases = [] } = await kms.send(new ListAliasesCommand({}));
  for (const alias of Aliases.filter((item) => mine(item.AliasName?.replace('alias/', '')))) {
    await kms.send(new DeleteAliasCommand({ AliasName: alias.AliasName })).catch(ignore);
    await kms
      .send(
        new ScheduleKeyDeletionCommand({
          KeyId: alias.TargetKeyId,
          PendingWindowInDays: KEY_DELETION_DAYS,
        }),
      )
      .then(() => leftovers.push(`KMS key ${alias.TargetKeyId} (pending deletion)`))
      .catch(ignore);
  }
  const { ExportTasks = [] } = await rds.send(new DescribeExportTasksCommand({}));
  for (const task of ExportTasks.filter((item) => mine(item.ExportTaskIdentifier))) {
    leftovers.push(`export task ${task.ExportTaskIdentifier} (RDS cannot delete export tasks)`);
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
    await takeSnapshots(page);
    await checkSystemSnapshots(page);
    await checkDetailsAndTags(page);
    await copySnapshot(page);
    await migrateSnapshot(page);
    await upgradeSnapshot(page);
    await exportSnapshot(page);
    await automatedBackups(page);
    await deleteSnapshots(page);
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
for (const leftover of leftovers) log(`Left behind: ${leftover}`);
if (problems.length > 0) {
  console.error(`[rds-backups smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
