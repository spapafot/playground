// Browser smoke test for the Secrets Manager secret page. Needs the API (8787), the web dev
// server (5173) and the emulator running. Usage:
//   node scripts/smoke/secretsmanager-secret.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
//
// It stores a secret through the API and a rotation function (role, function, permission) with
// the SDK, then drives the page: the details and the sample code, retrieve, hide and edit the
// value, edit the description, tags and resource policy (which stays typed while another tab is
// open), configure rotation and watch AWSCURRENT move, choose days of the week and the alternating
// users strategy, replicate to a Region and remove the replica, schedule the deletion and cancel it
// again. Everything it made is deleted.
import { CloudWatchLogsClient, DeleteLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  AddPermissionCommand,
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { strToU8, zipSync } from 'fflate';
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
const ACCOUNT_ID = '000000000000';
const STEP_TIMEOUT_MS = 20_000;
const ROTATION_TIMEOUT_MS = 30_000;
const POLL_MS = 1000;
const FUNCTION_ACTIVE_ATTEMPTS = 30;
const SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 500;
const REPLICA_REGION = 'eu-west-1';
const REPLICA_REGION_NAME = 'Europe (Ireland)';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const sessionDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'secretsmanager-secret');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const secretName = `lc-sm-smoke-${suffix}/app`;
const adminSecretName = `lc-sm-smoke-${suffix}/admin`;
const functionName = `lc-sm-smoke-${suffix}-rotate`;
const roleName = `lc-sm-smoke-${suffix}-role`;
const rolePolicyName = 'secrets-manager-rotation';
const logGroupName = `/aws/lambda/${functionName}`;
const secretPath = `/secretsmanager/secret/${encodeURIComponent(secretName)}`;
const secretApiPath = `/secretsmanager/secrets/${encodeURIComponent(secretName)}`;

// A rotation function for a secret that is not tied to a database: createSecret stores a new
// password as AWSPENDING, finishSecret moves AWSCURRENT to it; setSecret and testSecret have
// nothing to do
const ROTATION_HANDLER = `import {
  DescribeSecretCommand,
  GetSecretValueCommand,
  PutSecretValueCommand,
  SecretsManagerClient,
  UpdateSecretVersionStageCommand,
} from '@aws-sdk/client-secrets-manager';

const client = new SecretsManagerClient({});

export const handler = async ({ SecretId, ClientRequestToken, Step }) => {
  if (Step === 'createSecret') {
    const current = await client.send(
      new GetSecretValueCommand({ SecretId, VersionStage: 'AWSCURRENT' }),
    );
    const value = JSON.parse(current.SecretString);
    value.password = 'rotated-' + ClientRequestToken.slice(0, 8);
    await client.send(
      new PutSecretValueCommand({
        SecretId,
        ClientRequestToken,
        SecretString: JSON.stringify(value),
        VersionStages: ['AWSPENDING'],
      }),
    );
  } else if (Step === 'finishSecret') {
    const metadata = await client.send(new DescribeSecretCommand({ SecretId }));
    const currentVersion = Object.entries(metadata.VersionIdsToStages ?? {}).find(([, stages]) =>
      stages.includes('AWSCURRENT'),
    )?.[0];
    if (currentVersion === ClientRequestToken) return;
    await client.send(
      new UpdateSecretVersionStageCommand({
        SecretId,
        VersionStage: 'AWSCURRENT',
        MoveToVersionId: ClientRequestToken,
        RemoveFromVersionId: currentVersion,
      }),
    );
  }
};
`;

const POLICY = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: `arn:aws:iam::${ACCOUNT_ID}:root` },
        Action: 'secretsmanager:GetSecretValue',
        Resource: '*',
      },
    ],
  },
  null,
  2,
);

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[secretsmanager-secret smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function readEmulatorSession() {
  const credentials = readFileSync(path.join(sessionDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) => credentials.match(new RegExp(`${key}\\s*=\\s*(.+)`))?.[1]?.trim() ?? '';
  return {
    credentials: {
      accessKeyId: value('aws_access_key_id'),
      secretAccessKey: value('aws_secret_access_key'),
    },
    ca: readFileSync(path.join(sessionDirectory, 'ca.pem')),
  };
}

const session = readEmulatorSession();
const clientSettings = {
  endpoint: EMULATOR_ENDPOINT,
  region: REGION,
  credentials: session.credentials,
  requestHandler: new NodeHttpHandler({ httpsAgent: new https.Agent({ ca: session.ca }) }),
};
const iam = new IAMClient({ ...clientSettings, disableHostPrefix: true });
const lambda = new LambdaClient(clientSettings);
const logs = new CloudWatchLogsClient(clientSettings);

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

async function ignoreFailure(label, action) {
  try {
    await action();
  } catch (error) {
    log(`Clean-up: ${label} skipped (${error instanceof Error ? error.message : String(error)})`);
  }
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 400) {
      recordProblem(`API ${response.request().method()} ${response.url()} -> ${response.status()}`);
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
    for (const warmUpPath of ['/secretsmanager/listsecrets', secretPath]) {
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

/** Replaces the text of the code editor through ace, which avoids its bracket pairing. */
async function setEditorText(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await editor.evaluate((element, value) => element.env.editor.setValue(value, 1), text);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function openTab(page, tabName) {
  await page.getByRole('tab', { name: tabName, exact: true }).click();
}

async function chooseOption(page, scope, buttonName, optionName) {
  await scope.getByRole('button', { name: buttonName }).click();
  await page.getByRole('option', { name: optionName }).first().click();
}

async function waitUntil(description, check, timeoutMs = STEP_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting until ${description}`);
}

async function currentVersionId() {
  const { versions } = await api('GET', `${secretApiPath}/versions`);
  return versions.find((version) => version.stages.includes('AWSCURRENT'))?.versionId;
}

async function createRotationFunction() {
  log(`Creating the rotation function ${functionName} with its role`);
  await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      AssumeRolePolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Service: 'lambda.amazonaws.com' },
            Action: 'sts:AssumeRole',
          },
        ],
      }),
    }),
  );
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: rolePolicyName,
      PolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: ['secretsmanager:*', 'logs:*'], Resource: '*' }],
      }),
    }),
  );
  await lambda.send(
    new CreateFunctionCommand({
      FunctionName: functionName,
      Runtime: 'nodejs22.x',
      Role: `arn:aws:iam::${ACCOUNT_ID}:role/${roleName}`,
      Handler: 'index.handler',
      Timeout: 30,
      Code: { ZipFile: zipSync({ 'index.mjs': strToU8(ROTATION_HANDLER) }) },
    }),
  );
  for (let attempt = 0; attempt < FUNCTION_ACTIVE_ATTEMPTS; attempt += 1) {
    const configuration = await lambda.send(
      new GetFunctionConfigurationCommand({ FunctionName: functionName }),
    );
    if (configuration.State === 'Active') break;
    if (attempt === FUNCTION_ACTIVE_ATTEMPTS - 1) {
      throw new Error(`Function ${functionName} did not become Active`);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  await lambda.send(
    new AddPermissionCommand({
      FunctionName: functionName,
      StatementId: 'secrets-manager-rotation',
      Action: 'lambda:InvokeFunction',
      Principal: 'secretsmanager.amazonaws.com',
    }),
  );
}

async function storeSecret() {
  log(`Storing ${secretName} through the API`);
  await api('POST', '/secretsmanager/secrets', {
    name: secretName,
    description: 'Stored by the smoke test',
    secretString: JSON.stringify({
      username: 'admin',
      password: 'first-password',
      engine: 'mysql',
    }),
    tags: { env: 'smoke' },
  });
  await api('POST', '/secretsmanager/secrets', {
    name: adminSecretName,
    secretString: JSON.stringify({ username: 'root', password: 'root-password' }),
  });
}

/** The value next to a label of the page's key-value pairs. */
function detailValue(page, label) {
  return page.locator('dt').filter({ hasText: label }).locator('xpath=following-sibling::dd[1]');
}

async function checkOverview(page) {
  log('Show the details and the sample code');
  await openPage(
    page,
    `${BASE_URL}${secretPath}`,
    page.getByRole('heading', { level: 2, name: 'Secret details' }),
  );
  await page.getByText('Stored by the smoke test').waitFor();
  const secretType = await detailValue(page, 'Secret type').textContent();
  if (secretType !== '-') problems.push(`The secret type reads "${secretType}"`);
  const sourceCode = page.getByLabel('Source code', { exact: true });
  await sourceCode.getByText(`get_secret_string("${secretName}")`, { exact: false }).waitFor();
  await screenshot(page, 'overview');
  await openTab(page, 'SDK Clients');
  await sourceCode.getByText(`SecretId: "${secretName}"`, { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Python 3' }).click();
  await sourceCode.getByText(`SecretId="${secretName}"`, { exact: false }).waitFor();
  await screenshot(page, 'sample-code-sdk');
}

async function checkSecretValue(page) {
  log('Retrieve, hide and edit the secret value');
  await page.getByRole('button', { name: 'Retrieve secret value' }).click();
  const valueTable = page.getByRole('table', { name: 'Secret key/value pairs' });
  await valueTable.getByText('first-password').waitFor();
  await screenshot(page, 'value-retrieved');
  await page.getByRole('button', { name: 'Hide secret value' }).click();
  await page.getByRole('button', { name: 'Retrieve secret value' }).waitFor();
  if (await page.getByText('first-password').count()) {
    problems.push('The value was still shown after "Hide secret value"');
  }

  await page.getByRole('button', { name: 'Retrieve secret value' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit secret value' });
  await dialog.getByRole('textbox', { name: 'Secret value 2' }).fill('second-password');
  await screenshot(page, 'edit-value');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Secret value of ${secretName} updated.`);
  await valueTable.getByText('second-password').waitFor();

  await openTab(page, 'Versions');
  await page.getByText('AWSPREVIOUS').waitFor();
  await page
    .getByRole('heading', { name: /Secret versions/ })
    .getByText('(2)')
    .waitFor();
  await screenshot(page, 'versions-after-edit');
}

async function checkDescriptionAndTags(page) {
  log('Edit the description and the tags');
  await openTab(page, 'Overview');
  await page.getByRole('button', { name: 'Secret details actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit description' }).click();
  const descriptionDialog = page.getByRole('dialog', { name: 'Edit description' });
  await descriptionDialog.getByRole('textbox', { name: 'Description' }).fill('Edited by smoke');
  await descriptionDialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Description of secret ${secretName} updated.`);
  await page.getByText('Edited by smoke', { exact: true }).waitFor();

  await openTab(page, 'Tags');
  await page.getByRole('button', { name: 'Edit tags' }).click();
  const tagsDialog = page.getByRole('dialog', { name: 'Edit tags' });
  await tagsDialog.getByRole('button', { name: 'Add new tag' }).click();
  await tagsDialog.getByPlaceholder('Enter key').nth(1).fill('team');
  await tagsDialog.getByPlaceholder('Enter value').nth(1).fill('platform');
  await tagsDialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Tags of secret ${secretName} updated.`);
  await page.getByRole('cell', { name: 'platform' }).waitFor();
  const { secret } = await api('GET', secretApiPath);
  if (secret.tags.team !== 'platform' || secret.tags.env !== 'smoke') {
    problems.push(`Tags after the edit: ${JSON.stringify(secret.tags)}`);
  }
  await screenshot(page, 'tags');
}

async function checkResourcePolicy(page) {
  log('Save and delete a resource policy');
  await openTab(page, 'Overview');
  await page.getByRole('button', { name: 'Edit permissions' }).click();
  await setEditorText(page, '');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Enter a policy. To go on without a policy, choose Cancel.').waitFor();
  await setEditorText(page, POLICY);
  await openTab(page, 'Tags');
  await page.getByRole('button', { name: 'Edit tags' }).waitFor();
  await openTab(page, 'Overview');
  await page.locator('.ace_editor').first().waitFor();
  const keptText = await page
    .locator('.ace_editor')
    .first()
    .evaluate((element) => element.env.editor.getValue());
  if (keptText !== POLICY) problems.push(`The typed policy after a tab change: ${keptText}`);
  await chooseOption(page, page, /^Select a statement/, 'Statement 1');
  await chooseOption(page, page, /^Actions .*Choose actions/, /^DescribeSecret$/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add new statement' }).click();
  await page.getByRole('button', { name: 'Add principal' }).click();
  await chooseOption(page, page, /Principal type 1/, 'AWS service');
  await page.getByRole('textbox', { name: 'Principal 1' }).fill('lambda.amazonaws.com');
  await chooseOption(page, page, /^Actions .*Choose actions/, /^GetSecretValue$/);
  await page.keyboard.press('Escape');
  // Typed key by key: the text may not lose a condition while its row is not complete
  await page.getByRole('button', { name: 'Add condition' }).click();
  await page.getByRole('textbox', { name: 'Condition key 1' }).pressSequentially('aws:username');
  await page.getByRole('textbox', { name: 'Condition value 1' }).pressSequentially('smoke');
  await page.getByRole('button', { name: 'Add condition' }).click();
  await page.getByRole('textbox', { name: 'Condition key 2' }).pressSequentially('aws:username');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Statement2: complete or remove the rows with an error.').waitFor();
  await page.getByText(/^Another condition has this operator and key already/).waitFor();
  await screenshot(page, 'policy-statement-panel');
  await page.getByRole('textbox', { name: 'Condition key 2' }).fill('aws:userid');
  await page.getByRole('textbox', { name: 'Condition value 2' }).pressSequentially('other');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Resource policy of secret ${secretName} saved.`);
  const { policy } = await api('GET', `${secretApiPath}/policy`);
  const [first, second] = JSON.parse(policy).Statement;
  if (
    !first.Action.includes('secretsmanager:DescribeSecret') ||
    second.Principal.Service !== 'lambda.amazonaws.com' ||
    Object.keys(second.Condition?.StringEquals ?? {}).join() !== 'aws:username,aws:userid'
  ) {
    problems.push(`The policy after the statement panel: ${policy}`);
  }
  await page
    .getByLabel('Resource policy', { exact: true })
    .getByText(/secretsmanager:GetSecretValue/)
    .waitFor();
  await screenshot(page, 'policy-saved');

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete resource policy' });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Resource policy of secret ${secretName} deleted.`);
  await page
    .getByRole('button', { name: 'Delete', exact: true })
    .first()
    .waitFor({ state: 'detached' });
}

async function checkRotation(page) {
  log('Configure rotation and wait for AWSCURRENT to move');
  const versionBefore = await currentVersionId();
  await openTab(page, 'Rotation');
  await page.getByText('Disabled', { exact: true }).waitFor();
  if (await page.getByRole('button', { name: 'Rotate secret immediately' }).count()) {
    problems.push('"Rotate secret immediately" shows while rotation is off');
  }
  await screenshot(page, 'rotation-off');
  await page.getByRole('button', { name: 'Edit rotation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit rotation configuration' });
  const hours = dialog.getByRole('spinbutton', { name: 'Every N hours' });
  await hours.waitFor();
  if (await hours.inputValue()) problems.push('The dialog suggests a number of hours');
  await screenshot(page, 'edit-rotation-off');
  await dialog.getByRole('checkbox', { name: 'Automatic rotation' }).check();
  if (!(await dialog.getByRole('checkbox', { name: /Rotate immediately/ }).isChecked())) {
    problems.push('"Rotate immediately" is not checked when rotation is turned on');
  }
  await hours.fill('12');
  await chooseOption(page, dialog, /^Lambda rotation function/, functionName);
  await screenshot(page, 'edit-rotation');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Rotation configuration of secret ${secretName} updated.`);
  await page.getByText('Enabled', { exact: true }).waitFor();
  await page.getByText('rate(12 hours)').waitFor();
  await page.getByRole('link', { name: functionName }).waitFor();

  await waitUntil(
    'the rotation moved AWSCURRENT',
    async () => {
      const versionNow = await currentVersionId();
      return versionNow !== undefined && versionNow !== versionBefore;
    },
    ROTATION_TIMEOUT_MS,
  );
  const versionAfter = await currentVersionId();
  await openTab(page, 'Versions');
  await page.getByRole('button', { name: 'Refresh secret versions' }).click();
  await page.getByRole('row').filter({ hasText: versionAfter }).getByText('AWSCURRENT').waitFor();
  await page.getByRole('row').filter({ hasText: versionBefore }).getByText('AWSPREVIOUS').waitFor();
  await screenshot(page, 'versions-after-rotation');

  await openTab(page, 'Rotation');
  await page.getByRole('button', { name: 'Refresh secret details' }).click();
  await waitUntil(
    'the rotation date is shown',
    async () => (await detailValue(page, 'Last rotated date (UTC)').textContent()) !== '-',
  );
  await screenshot(page, 'rotation-on');
}

async function checkRotationStrategy(page) {
  log('Rotate on days of the week with alternating users');
  await page.getByRole('button', { name: 'Edit rotation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit rotation configuration' });
  await dialog.getByRole('radio', { name: 'Single user' }).waitFor();
  if (await dialog.getByRole('checkbox', { name: /Rotate immediately/ }).isChecked()) {
    problems.push('"Rotate immediately" is checked for a secret that rotates already');
  }
  await chooseOption(page, dialog, /^Time unit /, 'Weeks');
  await dialog.getByRole('button', { name: /^Days of the week/ }).click();
  await page.getByRole('option', { name: 'Monday' }).click();
  await page.getByRole('option', { name: 'Saturday' }).click();
  await page.keyboard.press('Escape');
  await chooseOption(page, dialog, /^Start time /, '18:00');
  await dialog.getByRole('radio', { name: 'Alternating users' }).check();
  await chooseOption(page, dialog, /^Secret that performs rotation/, adminSecretName);
  await dialog.getByText(/^Saving adds the key masterarn/).waitFor();
  await screenshot(page, 'edit-rotation-strategy');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Rotation configuration of secret ${secretName} updated.`);
  await page.getByText('cron(0 18 ? * MON,SAT *)').waitFor();
  const { value } = await api('GET', `${secretApiPath}/value`);
  const { masterarn, engine } = JSON.parse(value.secretString);
  if (!masterarn?.includes(adminSecretName) || engine !== 'mysql') {
    problems.push(`The value after the new strategy: masterarn ${masterarn}, engine ${engine}`);
  }

  await page.getByRole('button', { name: 'Edit rotation' }).click();
  await dialog.getByRole('radio', { name: 'Alternating users' }).waitFor();
  await dialog.getByRole('button', { name: /^Time unit Weeks/ }).waitFor();
  await screenshot(page, 'edit-rotation-weeks');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
}

async function checkReplication(page) {
  log(`Replicate to ${REPLICA_REGION} and remove the replica`);
  await openTab(page, 'Replication');
  await page.getByText('Playground runs one Region, us-east-1.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Add Region' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Replicate secret to other Regions' });
  await chooseOption(page, dialog, /AWS Region for replication 1 of 1/, REPLICA_REGION_NAME);
  await dialog.getByRole('button', { name: 'Replicate' }).click();
  await expectFlash(page, `Secret ${secretName} is being replicated to ${REPLICA_REGION_NAME}.`);
  const row = page.getByRole('row').filter({ hasText: REPLICA_REGION_NAME });
  await row.getByText('In sync').waitFor();
  await screenshot(page, 'replica-in-sync');

  await row.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Remove replicas' }).click();
  const removeDialog = page.getByRole('dialog', { name: 'Remove replicas' });
  await removeDialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await expectFlash(
    page,
    `Removed the replicas of secret ${secretName} in ${REPLICA_REGION_NAME}.`,
  );
  await page.getByText('No replicas').waitFor();
}

async function checkDeletion(page) {
  log('Schedule the deletion, then cancel it');
  await openTab(page, 'Overview');
  await page.getByRole('button', { name: 'Secret details actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete secret' }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule secret deletion' });
  await dialog.getByRole('spinbutton', { name: 'Waiting period (in days)' }).fill('7');
  await screenshot(page, 'schedule-deletion');
  await dialog.getByRole('button', { name: 'Schedule deletion' }).click();
  await page.waitForURL(`${BASE_URL}/secretsmanager/listsecrets`);
  await expectFlash(page, `Secret ${secretName} is scheduled for deletion on`);
  await screenshot(page, 'list-after-deletion');

  await openPage(
    page,
    `${BASE_URL}${secretPath}`,
    page.getByText('It was marked for deletion on', { exact: false }),
  );
  const retrieve = page.getByRole('button', { name: 'Retrieve secret value' });
  if ((await retrieve.getAttribute('aria-disabled')) !== 'true') {
    problems.push('"Retrieve secret value" stayed enabled on a secret scheduled for deletion');
  }
  await screenshot(page, 'scheduled-for-deletion');
  await page.getByRole('button', { name: 'Cancel deletion' }).click();
  await expectFlash(page, `Deletion of secret ${secretName} canceled.`);
  await page.getByText('It was marked for deletion on', { exact: false }).waitFor({
    state: 'detached',
  });
  await page
    .getByText("The resource policy can't be read while the secret is scheduled for deletion.")
    .waitFor({ state: 'detached' });
  if ((await retrieve.getAttribute('aria-disabled')) === 'true') {
    problems.push('"Retrieve secret value" stayed disabled after the deletion was canceled');
  }
}

async function cleanUp() {
  log('Cleaning up');
  await ignoreFailure('remove replicas', () =>
    api('POST', `${secretApiPath}/replicas/remove`, { regions: [REPLICA_REGION] }),
  );
  await ignoreFailure('delete secret', () => api('DELETE', `${secretApiPath}?force=true`));
  await ignoreFailure('delete admin secret', () =>
    api('DELETE', `/secretsmanager/secrets/${encodeURIComponent(adminSecretName)}?force=true`),
  );
  await ignoreFailure('delete function', () =>
    lambda.send(new DeleteFunctionCommand({ FunctionName: functionName })),
  );
  await ignoreFailure('delete role policy', () =>
    iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: rolePolicyName })),
  );
  await ignoreFailure('delete role', () => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
  await ignoreFailure('delete log group', () =>
    logs.send(new DeleteLogGroupCommand({ logGroupName })),
  );
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    await createRotationFunction();
    await storeSecret();
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await checkOverview(page);
    await checkSecretValue(page);
    await checkDescriptionAndTags(page);
    await checkResourcePolicy(page);
    await checkRotation(page);
    await checkRotationStrategy(page);
    await checkReplication(page);
    await checkDeletion(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[secretsmanager-secret smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
