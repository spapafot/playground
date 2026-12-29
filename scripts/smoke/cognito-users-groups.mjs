// Browser smoke test for the Cognito users, groups and user import pages. Needs the API, the web
// dev server and the emulator running. It creates an email-sign-in user pool with the SDK, then
// in the browser creates a user and a group, adds the user to the group, disables, enables and
// resets the user, remembers and forgets a device, revokes a session, gives feedback about a sign-in event, imports
// two users from a CSV file (with a new IAM role and password hashes) and reads the job's log,
// deletes the group and the user, and finally deletes the pool and the role.
// Usage: node scripts/smoke/cognito-users-groups.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  AdminInitiateAuthCommand,
  CognitoIdentityProviderClient,
  ConfirmDeviceCommand,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  SetUserPoolSessionConfigurationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { DeleteRoleCommand, DeleteRolePolicyCommand, IAMClient } from '@aws-sdk/client-iam';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { expectTitle } from './lib/expect-title.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
const STEP_TIMEOUT_MS = 20_000;
const IMPORT_TIMEOUT_MS = 30_000;
const SETTLE_MS = 1500;
const PASSWORD = 'Lc-cog-Passw0rd!';
const DEVICE_NAME = 'Smoke laptop';
const SRP_VERIFIER_BYTES = 384;
const SRP_SALT_BYTES = 16;
const BCRYPT_HASH = '$2b$10$abcdefghijklmnopqrstuuJ9Q5mZ1xq0wq7o8y9z0A1B2C3D4E5F6';
/** The inline policy Playground puts on a new import role; it goes before the role. */
const IMPORT_ROLE_POLICY_NAME = 'CognitoUserImportCloudWatchLogs';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cognito-users-groups');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-cog-users-smoke-${suffix}`;
const names = {
  pool: prefix,
  email: `${prefix}@example.com`,
  group: `${prefix}-group`,
  job: `${prefix}-job`,
  role: `${prefix}-role`,
  imported: [`${prefix}-imp1@example.com`, `${prefix}-imp2@example.com`],
};

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
const created = { poolId: '', userName: '', roleCreated: false };

function log(message) {
  console.log(`[cognito-users-groups smoke] ${message}`);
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
    disableHostPrefix: true,
  };
}

const cognito = new CognitoIdentityProviderClient(clientConfig());
const iam = new IAMClient(clientConfig());

async function apiJson(apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

function poolPath(section) {
  return `${BASE_URL}/cognito/user-pools/${created.poolId}/user-management/${section}`;
}

async function createPool() {
  const { UserPool } = await cognito.send(
    new CreateUserPoolCommand({
      PoolName: names.pool,
      UsernameAttributes: ['email'],
      AutoVerifiedAttributes: ['email'],
      // Threat protection keeps the event history of a user
      UserPoolTier: 'PLUS',
      UserPoolAddOns: { AdvancedSecurityMode: 'AUDIT' },
      DeviceConfiguration: { DeviceOnlyRememberedOnUserPrompt: true },
    }),
  );
  created.poolId = UserPool?.Id ?? '';
  if (!created.poolId) throw new Error('CreateUserPool returned no pool ID.');
  await cognito.send(
    new SetUserPoolSessionConfigurationCommand({
      UserPoolId: created.poolId,
      UserSessionTracking: 'ENABLED',
      TokenSession: { MaxPerUser: 20 },
    }),
  );
  log(`Created user pool ${created.poolId}`);
}

/** Signs the user in as an app would, on a device that Cognito then tracks. */
async function signInOnDevice() {
  const { UserPoolClient } = await cognito.send(
    new CreateUserPoolClientCommand({
      UserPoolId: created.poolId,
      ClientName: `${prefix}-client`,
      ExplicitAuthFlows: ['ALLOW_ADMIN_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    }),
  );
  const { AuthenticationResult } = await cognito.send(
    new AdminInitiateAuthCommand({
      UserPoolId: created.poolId,
      ClientId: UserPoolClient.ClientId,
      AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: names.email, PASSWORD: `${PASSWORD}2` },
    }),
  );
  await cognito.send(
    new ConfirmDeviceCommand({
      AccessToken: AuthenticationResult.AccessToken,
      DeviceKey: AuthenticationResult.NewDeviceMetadata.DeviceKey,
      DeviceName: DEVICE_NAME,
      DeviceSecretVerifierConfig: {
        PasswordVerifier: Buffer.alloc(SRP_VERIFIER_BYTES, 7).toString('base64'),
        Salt: Buffer.alloc(SRP_SALT_BYTES, 3).toString('base64'),
      },
    }),
  );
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
    for (const section of [
      'users',
      'users/create',
      'users/create-import-job',
      'groups',
      'groups/create',
    ]) {
      await page.goto(poolPath(section));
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

async function chooseAction(page, item) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function confirmDialog(page, dialogName, buttonName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('button', { name: buttonName, exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
}

async function createUser(page) {
  log('Users list');
  await openPage(page, poolPath('users'), page.getByRole('heading', { level: 1, name: 'Users' }));
  await expectTitle(page, `Users | ${names.pool}`);
  await page.getByText('This user pool has no users.').waitFor();
  await screenshot(page, 'users-empty');

  log('Create user');
  await page.getByRole('button', { name: 'Create user' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create user' }).waitFor();
  await page.getByRole('textbox', { name: 'Email address' }).fill(names.email);
  await page.getByRole('checkbox', { name: 'Mark email address as verified' }).check();
  await page.getByRole('radio', { name: 'Set a password' }).check();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await screenshot(page, 'create-user');
  await page.getByRole('button', { name: 'Create user' }).click();
  await expectFlash(page, `User ${names.email} created.`);
  await page.getByRole('heading', { level: 1, name: 'Users' }).waitFor();
  const { users } = await apiJson(
    `/cognito/user-pools/${created.poolId}/users?property=email&value=${encodeURIComponent(names.email)}`,
  );
  created.userName = users[0]?.userName ?? '';
  if (!created.userName) throw new Error('The created user is not listed.');
  await page.getByRole('link', { name: created.userName, exact: true }).waitFor();
  await screenshot(page, 'users-list');
}

async function createGroupAndAddUser(page) {
  log('Create group');
  await openPage(page, poolPath('groups'), page.getByRole('heading', { level: 1, name: 'Groups' }));
  await page.getByRole('button', { name: 'Create group' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create group' }).waitFor();
  await page.getByLabel('Group name').fill(names.group);
  await page.getByLabel('Description').fill('Smoke test group');
  await page.getByLabel('Precedence').fill('1');
  await page.getByRole('button', { name: 'Create group' }).click();
  await expectFlash(page, `Group ${names.group} created.`);
  await page.getByRole('heading', { level: 1, name: names.group }).waitFor();

  log('Add user to group');
  await page.getByRole('button', { name: 'Add user to group' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Add user to group' });
  await dialog.getByRole('button', { name: /User/ }).click();
  await dialog.getByRole('option', { name: new RegExp(names.email) }).click();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expectFlash(page, `User ${names.email} added to group ${names.group}.`);
  await page
    .getByRole('table', { name: 'Group members' })
    .getByRole('link', { name: created.userName, exact: true })
    .waitFor();
  await screenshot(page, 'group-detail');
}

async function deviceAndEvents(page) {
  log('Remember and forget a device');
  await page.getByText('No devices', { exact: true }).waitFor();
  await page.getByText('No events', { exact: true }).waitFor();
  await signInOnDevice();
  await page.reload();
  await page.getByRole('radio', { name: `Select ${DEVICE_NAME}` }).click();
  await page.getByRole('button', { name: 'Remember', exact: true }).click();
  await expectFlash(page, `Device ${DEVICE_NAME} is now remembered.`);
  await page.getByRole('button', { name: 'Do not remember', exact: true }).waitFor();

  log('Feedback about a sign-in event');
  await page.getByRole('radio', { name: /^Select Sign-in of/ }).click();
  await page.getByRole('button', { name: 'Mark as invalid' }).click();
  await expectFlash(page, 'Event marked as invalid.');
  await page.getByRole('cell', { name: 'Invalid', exact: true }).waitFor();
  await screenshot(page, 'device-and-events');

  log('Revoke a session');
  await page.getByRole('radio', { name: /^Select tkn/ }).click();
  await page.getByRole('button', { name: 'Revoke', exact: true }).click();
  await confirmDialog(page, 'Revoke session?', 'Revoke');
  await expectFlash(page, /^Session tkn\w+ revoked\.$/);
  await page.getByText('No sessions', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Forget', exact: true }).click();
  await confirmDialog(page, 'Forget device?', 'Forget');
  await expectFlash(page, `Device ${DEVICE_NAME} forgotten.`);
  await page.getByText('No devices', { exact: true }).waitFor();
}

async function userActions(page) {
  log('User details');
  await page.getByRole('link', { name: created.userName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: created.userName }).waitFor();
  await page
    .getByRole('table', { name: 'Group memberships' })
    .getByRole('link', { name: names.group, exact: true })
    .waitFor();

  log('Disable and enable user access');
  await chooseAction(page, 'Disable user access');
  await confirmDialog(page, 'Disable user access?', 'Disable');
  await expectFlash(page, `User access disabled for ${names.email}.`);
  await page.getByText('Disabled', { exact: true }).first().waitFor();
  await chooseAction(page, 'Enable user access');
  await expectFlash(page, `User access enabled for ${names.email}.`);
  await page.getByText('Enabled', { exact: true }).first().waitFor();

  // Cognito resets only a confirmed user's password; a permanent password confirms the user
  log('Set a permanent password');
  await chooseAction(page, 'Set password');
  const passwordDialog = page.getByRole('dialog', { name: 'Set password' });
  await passwordDialog.getByLabel('Password', { exact: true }).fill(`${PASSWORD}2`);
  await passwordDialog.getByRole('checkbox', { name: /Set as a permanent password/ }).check();
  await passwordDialog.getByRole('button', { name: 'Set password', exact: true }).click();
  await expectFlash(page, `Password for user ${names.email} set.`);
  await page.getByText('Confirmed', { exact: true }).first().waitFor();

  await deviceAndEvents(page);

  log('Reset password');
  await chooseAction(page, 'Reset password');
  await confirmDialog(page, 'Reset password?', 'Reset password');
  await expectFlash(page, `Password reset for user ${names.email}.`);
  await page.getByText('Reset required', { exact: true }).first().waitFor();
  await screenshot(page, 'user-detail');
}

async function writeImportCsv() {
  const { csvHeader } = await apiJson(`/cognito/user-pools/${created.poolId}/csv-header`);
  const rows = names.imported.map((email) =>
    csvHeader
      .map(
        (column) =>
          ({
            'cognito:username': email,
            email,
            email_verified: 'true',
            'cognito:mfa_enabled': 'false',
            password_hash: BCRYPT_HASH,
          })[column] ?? '',
      )
      .join(','),
  );
  const filePath = path.join(screenshotDirectory, `${prefix}.csv`);
  writeFileSync(filePath, `${csvHeader.join(',')}\n${rows.join('\n')}\n`);
  return filePath;
}

async function importUsers(page) {
  log('Create import job');
  const csvPath = await writeImportCsv();
  await openPage(page, poolPath('users'), page.getByRole('heading', { level: 1, name: 'Users' }));
  await page.getByRole('button', { name: 'Create import job' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create import job' }).waitFor();
  await page.getByLabel('Job name').fill(names.job);
  await page.getByLabel('IAM role name').fill(names.role);
  await page.locator('input[type="file"]').setInputFiles(csvPath);
  await page.getByText(path.basename(csvPath)).waitFor();
  await page.getByRole('checkbox', { name: /Import users with password hashes/ }).check();
  await page.getByText('AWS Emulator does not keep the hashes.', { exact: false }).waitFor();
  await screenshot(page, 'create-import-job');
  await page.getByRole('button', { name: 'Create job' }).click();
  await expectFlash(page, `Import job ${names.job} created.`);
  created.roleCreated = true;

  log('Start the import and wait for it to finish');
  const importTable = page.getByRole('table', { name: 'Import users' });
  await importTable.getByRole('radio', { name: `Select ${names.job}` }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expectFlash(page, `Import job ${names.job} started.`);
  await importTable.getByText('Succeeded', { exact: true }).waitFor({ timeout: IMPORT_TIMEOUT_MS });
  const usersTable = page.getByRole('table', { name: 'Users' });
  for (const email of names.imported) {
    await usersTable.getByText(email, { exact: true }).waitFor();
  }
  await screenshot(page, 'import-succeeded');

  log('Read the log of the import job');
  await importTable.getByRole('link', { name: 'View logs' }).click();
  await page
    .getByText(/Line Number 2/)
    .first()
    .waitFor();
  await screenshot(page, 'import-log');
}

async function deleteThroughUi(page) {
  log('Delete group');
  await openPage(page, poolPath('groups'), page.getByRole('heading', { level: 1, name: 'Groups' }));
  await page.getByRole('radio', { name: `Select ${names.group}` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDialog(page, 'Delete group?', 'Delete');
  await expectFlash(page, `Group ${names.group} deleted.`);

  log('Delete user');
  await openPage(page, poolPath('users'), page.getByRole('heading', { level: 1, name: 'Users' }));
  await page.getByRole('radio', { name: `Select ${created.userName}` }).click();
  await page.getByRole('button', { name: 'Delete user', exact: true }).click();
  await confirmDialog(page, 'Delete user?', 'Delete');
  await expectFlash(page, `User ${names.email} deleted.`);
  await page
    .getByRole('link', { name: created.userName, exact: true })
    .waitFor({ state: 'detached' });
  await screenshot(page, 'after-delete');
}

async function cleanUp() {
  const ignore = () => {};
  if (created.poolId) {
    await cognito.send(new DeleteUserPoolCommand({ UserPoolId: created.poolId })).catch(ignore);
  }
  // The role may exist even when the job step failed after it was created
  await iam
    .send(
      new DeleteRolePolicyCommand({ RoleName: names.role, PolicyName: IMPORT_ROLE_POLICY_NAME }),
    )
    .catch(ignore);
  await iam.send(new DeleteRoleCommand({ RoleName: names.role })).catch((error) => {
    if (created.roleCreated) throw error;
  });
  log('Cleaned up');
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await createPool();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await createUser(page);
    await createGroupAndAddUser(page);
    await userActions(page);
    await importUsers(page);
    await deleteThroughUi(page);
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
  console.error(`[cognito-users-groups smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
