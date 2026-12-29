// Browser smoke test for the Lambda screens. Needs the API (8787), the web dev server (5173) and
// the emulator running. Usage: node scripts/smoke/lambda.mjs [screenshot directory]
import { readFileSync, mkdirSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  CreateRoleCommand,
  DeletePolicyCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListAttachedRolePoliciesCommand,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { createStack, deleteStacks } from './lib/cloudformation-stacks.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const REGION = 'us-east-1';
const ACCOUNT_ID = '000000000000';
const STEP_TIMEOUT_MS = 30_000;
const POLL_TIMEOUT_MS = 45_000;
const POLL_INTERVAL_MS = 2000;
const EDITOR_SETTLE_MS = 800;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
// Answers the run provokes on purpose, or that come from modules other builders are still
// building: they are not problems of the Lambda screens
const EXPECTED_API_ERRORS = [
  {
    method: 'POST',
    pattern: /\/api\/lambda\/functions\/[^/]+\/event-source-mappings$/,
    status: 400,
  },
  { method: 'GET', pattern: /\/api\/iam\/roles$/, status: 404 },
  // Add permissions is checked with a statement ID that is already taken
  {
    method: 'POST',
    pattern: /\/api\/lambda\/functions\/[^/]+\/policy\/statements$/,
    status: 409,
  },
];

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  new URL(EMULATOR_ENDPOINT).port,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lambda');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const nodeFunction = `lc-lambda-smoke-node-${suffix}`;
const pythonFunction = `lc-lambda-smoke-py-${suffix}`;
const queueName = `lc-lambda-smoke-q-${suffix}`;
const queueArn = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${queueName}`;
const sqsRoleName = `lc-lambda-smoke-sqs-role-${suffix}`;
const sqsRoleArn = `arn:aws:iam::${ACCOUNT_ID}:role/${sqsRoleName}`;
const codeMarker = `smoke-marker-${suffix}`;
const statementId = `lc-lw-a-smoke-sns-${suffix}`;
const topicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:lc-lw-a-smoke-topic-${suffix}`;
const durableFunction = `lc-lambda-smoke-durable-${suffix}`;
const stateMachineName = `lc-lambda-smoke-machine-${suffix}`;
const applicationName = `lc-lambda-smoke-app-${suffix}`;
const shareableEventName = 'smoke-shared';
// IoT rule names take letters, digits and underscores only
const iotRuleName = `lc_lambda_smoke_${suffix.replace(/-/g, '_')}`;
const corsOrigin = 'https://smoke.example.com';

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lambda smoke] ${message}`);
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

/** The Lambda module only creates roles with logs permissions; this one may also read SQS. */
function createIamClient() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return new IAMClient({
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  });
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
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function isExpectedApiError(method, url, status) {
  return EXPECTED_API_ERRORS.some(
    (expected) =>
      expected.method === method && expected.status === status && expected.pattern.test(url),
  );
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const request = response.request();
    const url = response.url().split('?')[0];
    if (!url.includes('/api/') || response.status() < 400) return;
    if (isExpectedApiError(request.method(), url, response.status())) return;
    recordProblem(`API ${request.method()} ${response.url()} -> ${response.status()}`);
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

/** Loads every Lambda route once so that dependency re-bundling happens before the run. */
async function warmUp(page) {
  const missing = 'lc-lambda-smoke-warm-up-missing';
  const warmUpPaths = [
    '/lambda/functions',
    '/lambda/functions/create',
    `/lambda/functions/${missing}`,
    `/lambda/functions/${missing}/edit/basic-settings`,
    `/lambda/functions/${missing}/edit/environment-variables`,
    `/lambda/functions/${missing}/edit/runtime-settings`,
    `/lambda/functions/${missing}/edit/function-url`,
    `/lambda/functions/${missing}/add/trigger`,
    `/lambda/functions/${missing}/add/permissions`,
    `/lambda/functions/${missing}/edit/permissions/${missing}`,
    `/lambda/functions/${missing}/create/alias`,
    `/lambda/functions/${missing}/aliases/live`,
    `/lambda/functions/${missing}/versions/1`,
  ];
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectText(page, text, timeout = STEP_TIMEOUT_MS) {
  // Flash messages also have a hidden copy in a live region; wait for the visible one
  await page.getByText(text).locator('visible=true').first().waitFor({ timeout });
}

function selectTrigger(page, selectLabel) {
  // A select's accessible name is its label followed by the chosen option
  return page.getByRole('button', { name: new RegExp(`^${selectLabel}`) }).first();
}

async function chooseSelectOption(page, selectLabel, optionLabel) {
  await selectTrigger(page, selectLabel).click();
  await page.getByRole('option', { name: optionLabel }).first().click();
}

async function replaceEditorText(page, editorIndex, text) {
  const editor = page.locator('.ace_editor').nth(editorIndex);
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  // Typing key by key races ace's live autocompletion, which swallows some keys
  await page.keyboard.insertText(text);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function openTab(page, tabName) {
  await page.getByRole('tab', { name: tabName, exact: true }).click();
}

async function openConfigurationSection(page, sectionName) {
  await openTab(page, 'Configuration');
  await page.getByRole('link', { name: sectionName, exact: true }).click();
}

async function createFunction(page, functionName, runtimeLabel, roleArn) {
  log(`Create function ${functionName} (${runtimeLabel})`);
  await openPage(
    page,
    `${BASE_URL}/lambda/functions`,
    page.getByRole('heading', { level: 1, name: /Event Functions/ }),
  );
  await page.getByRole('button', { name: 'Create Event Function' }).click();
  await page.getByRole('heading', { level: 1, name: /Create Event Function/ }).waitFor();
  await page.getByPlaceholder('myFunctionName').fill(functionName);
  await chooseSelectOption(page, 'Runtime', runtimeLabel);
  if (roleArn) {
    await page.getByRole('button', { name: /Additional settings/ }).click();
    await page.getByRole('checkbox', { name: 'Custom execution role' }).check();
    const arnInput = page.getByRole('textbox', { name: 'Role ARN' });
    const roleSelect = selectTrigger(page, 'Execution role');
    await arnInput.or(roleSelect).first().waitFor();
    if (await arnInput.isVisible()) {
      await arnInput.fill(roleArn);
    } else {
      await roleSelect.click();
      await page.getByRole('option', { name: sqsRoleName }).click();
    }
    await screenshot(page, `create-${runtimeLabel.split(' ')[0].toLowerCase()}-custom-role`);
  } else {
    await screenshot(page, `create-${runtimeLabel.split(' ')[0].toLowerCase()}`);
  }
  await page
    .locator('form')
    .getByRole('button', { name: 'Create Event Function', exact: true })
    .click();
  await expectText(page, `Successfully created the function ${functionName}.`);
  await page.getByRole('heading', { level: 1, name: functionName }).waitFor();
  await page.getByText('Code source').first().waitFor();
}

async function editDeployAndTestCode(page, newCode, logLine) {
  log('Code tab: edit, deploy and test');
  await page.locator('.ace_editor').first().waitFor();
  await replaceEditorText(page, 0, newCode);
  await expectText(page, 'Changes not deployed');
  await page.getByRole('button', { name: 'Deploy (Ctrl+Shift+U)' }).click();
  await expectText(page, /Successfully updated the function/);
  await expectText(page, 'Current');
  await page.getByRole('button', { name: 'Test (Ctrl+Shift+I)' }).first().click();
  const output = page.getByRole('region', { name: 'Execution results' });
  await output.getByText('Status: Succeeded').waitFor();
  await output.getByText(logLine).first().waitFor();
  await screenshot(page, 'code-tab-after-test');
}

async function saveAndRunTestEvent(page) {
  log('Test tab: save an event and test it');
  await openTab(page, 'Test');
  await page.getByPlaceholder('MyEventName').fill('smoke-event');
  await page.locator('.ace_editor').first().waitFor();
  await replaceEditorText(page, 0, '{"source": "smoke"}');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, 'The test event "smoke-event" was successfully saved.');
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await expectText(page, /Executing function: succeeded/);
  await page.getByRole('button', { name: 'Details' }).first().click();
  await page.getByLabel('Log output').waitFor();
  await screenshot(page, 'test-tab-result');
}

async function editBasicSettings(page, functionName) {
  log('Configuration: edit basic settings');
  await openConfigurationSection(page, 'General configuration');
  await page.getByRole('heading', { name: 'General configuration' }).waitFor();
  await screenshot(page, 'general-configuration');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit basic settings' }).waitFor();
  await page.getByRole('textbox', { name: 'Description' }).fill('Smoke test function');
  await page.getByRole('spinbutton', { name: 'Memory' }).fill('256');
  await page.getByRole('spinbutton', { name: 'Timeout seconds' }).fill('10');
  await screenshot(page, 'edit-basic-settings');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, `Successfully updated the function ${functionName}.`);
  await expectText(page, '256 MB');
  await expectText(page, '10 sec');
}

async function editEnvironmentVariables(page) {
  log('Configuration: environment variables');
  await openConfigurationSection(page, 'Environment variables');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit environment variables' }).waitFor();
  await page.getByRole('button', { name: 'Add environment variable' }).click();
  await page.getByRole('textbox', { name: 'Key 1' }).fill('GREETING');
  await page.getByRole('textbox', { name: 'Value 1' }).fill('hello-smoke');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, 'hello-smoke');
  await screenshot(page, 'environment-variables');
}

async function fillPermission(page, { principal, sourceArn }) {
  await page.getByRole('textbox', { name: 'Statement ID' }).fill(statementId);
  await page.getByRole('combobox', { name: 'Principal' }).fill(principal);
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Source ARN' }).fill(sourceArn);
}

async function managePermissions(page) {
  log('Configuration: add, edit, copy and delete a resource-based policy statement');
  await openConfigurationSection(page, 'Permissions');
  await expectText(page, "This Lambda function's policy is empty.");
  await page.getByRole('button', { name: 'Add individual permissions' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add permissions' }).waitFor();
  await fillPermission(page, { principal: 'sns.amazonaws.com', sourceArn: topicArn });
  await screenshot(page, 'add-permissions');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, `The statement ${statementId} was added to the policy of function`);
  const table = page.getByRole('table', { name: 'Resource-based policy statements' });
  await table.getByText(statementId).waitFor();

  log('Add permissions refuses a statement ID that is taken');
  await page.getByRole('button', { name: 'Add permissions', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Add permissions' }).waitFor();
  await fillPermission(page, { principal: 'events.amazonaws.com', sourceArn: topicArn });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, 'A statement with this ID already exists. Enter another statement ID.');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  log('Edit the statement and copy the policy');
  await table.getByRole('radio', { name: `Select ${statementId}` }).click();
  await page.getByRole('button', { name: 'Edit statement' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit permissions' }).waitFor();
  await page.getByRole('textbox', { name: 'Source account' }).fill(ACCOUNT_ID);
  await screenshot(page, 'edit-permissions');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, `The statement ${statementId} was updated.`);
  await table.getByText(/AWS:SourceAccount/).waitFor();
  await page.getByRole('button', { name: 'Copy policy' }).click();
  await expectText(page, 'Policy copied');
  await screenshot(page, 'permissions');

  await table.getByRole('radio', { name: `Select ${statementId}` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText(page, `Statement ${statementId} deleted successfully.`);
  await expectText(page, "This Lambda function's policy is empty.");
}

async function addSqsTrigger(page, functionName, { expectPermissionError }) {
  log(`Configuration: add an SQS trigger to ${functionName}`);
  await openConfigurationSection(page, 'Triggers');
  await page.getByRole('button', { name: 'Add trigger' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Add trigger' }).waitFor();
  await selectTrigger(page, 'Trigger source').click();
  await page.getByRole('option', { name: /SQS/ }).click();
  await page.getByRole('combobox', { name: 'SQS queue' }).fill(queueArn);
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: 'Activate trigger' }).check();
  await screenshot(page, 'add-trigger');
  // The filter criteria "Add" comes first; the form's primary "Add" is last
  await page.getByRole('button', { name: 'Add', exact: true }).last().click();
  if (expectPermissionError) {
    await expectText(page, /does not have permissions to call ReceiveMessage/);
    await screenshot(page, 'add-trigger-permission-error');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('tab', { name: 'Code', exact: true }).waitFor();
    return;
  }
  await expectText(page, `The trigger ${queueName} was successfully added to function`);
  await expectText(page, `SQS:`);
  await screenshot(page, 'triggers');
}

async function waitForTriggerDelivery(page, functionName) {
  log('The trigger delivers a queue message to the function');
  const queueUrl = `https://sqs.${REGION}.amazonaws.com/${ACCOUNT_ID}/${queueName}`;
  const before = await (await api('GET', `/lambda/functions/${functionName}/invocations`)).json();
  await api('POST', `/sqs/queues/${queueName}/messages`, { body: `{"from":"${queueUrl}"}` });
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const after = await (await api('GET', `/lambda/functions/${functionName}/invocations`)).json();
    if (after.invocations.length > before.invocations.length) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error('The SQS trigger did not invoke the function in time.');
}

/** The emulator records Lambda metrics as the function runs; the graphs read them on open. */
async function waitForInvocationMetrics(page) {
  const widget = page.getByRole('region', { name: 'Invocations', exact: true });
  // The legend item's text starts with the line marker's whitespace, so the pattern is unanchored
  const legend = widget.getByText(/Invocations \[sum: [1-9]\d*\]/).first();
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  await legend.waitFor({ timeout: POLL_INTERVAL_MS }).catch(() => {});
  while (Date.now() < deadline && !(await legend.isVisible())) {
    await page.getByRole('button', { name: 'Refresh metrics' }).click();
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
  if (!(await legend.isVisible())) {
    throw new Error('No Invocations metric data reached the Monitor graphs.');
  }
}

async function checkMonitor(page) {
  log('Monitor: CloudWatch metrics and recent invocations from CloudWatch Logs');
  await openTab(page, 'Monitor');
  await waitForInvocationMetrics(page);
  const table = page.getByRole('table', { name: 'Recent invocations' });
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if ((await table.getByRole('row').count()) > 1) break;
    await page.getByRole('button', { name: 'Refresh invocations' }).click();
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
  if ((await table.getByRole('row').count()) < 2) {
    throw new Error('No invocations reached CloudWatch Logs.');
  }
  await screenshot(page, 'monitor');
}

async function publishVersionAndAlias(page, functionName) {
  log('Actions: publish a version and create an alias');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Publish new version' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('smoke version');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `${functionName}:1` }).waitFor();
  await screenshot(page, 'version-1');
  await page.goto(`${BASE_URL}/lambda/functions/${functionName}/create/alias`);
  await page.getByRole('heading', { level: 1, name: 'Create alias' }).waitFor();
  await page.getByRole('textbox', { name: 'Name' }).fill('live');
  await chooseSelectOption(page, 'Version', '1');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'live' }).waitFor();
  await screenshot(page, 'alias-live');
  await page.goto(`${BASE_URL}/lambda/functions/${functionName}?tab=aliases`);
  await page.getByRole('link', { name: 'live' }).waitFor();
  await openTab(page, 'Versions');
  await page.getByRole('link', { name: '1', exact: true }).waitFor();
  await screenshot(page, 'versions');
}

async function pollUntilVisible(page, locator, refresh, what) {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  await locator.waitFor({ timeout: POLL_INTERVAL_MS }).catch(() => {});
  while (Date.now() < deadline && !(await locator.isVisible())) {
    await refresh();
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
  if (!(await locator.isVisible())) throw new Error(`${what} did not appear in time.`);
}

async function checkMonitorLogTables(page, functionName) {
  log('Monitor: Filter metrics by, the asynchronous widgets and the Logs Insights tables');
  await page.getByText('Filter metrics by', { exact: true }).first().waitFor();
  await page.getByRole('region', { name: 'Async events', exact: true }).waitFor();
  await page.getByRole('region', { name: 'Iterator age', exact: true }).waitFor();
  const title = 'Most expensive invocations in GB-seconds (memory assigned * billed duration)';
  const table = page.getByRole('table', { name: title });
  await pollUntilVisible(
    page,
    table.getByText(/[0-9a-f]{8}-[0-9a-f]{4}-/).first(),
    () => page.getByRole('button', { name: `Refresh ${title}` }).click(),
    `An invocation of ${functionName} in the most expensive table`,
  );
  await page.getByRole('table', { name: /^Failed invocations/ }).waitFor();
  await screenshot(page, 'monitor-log-tables');
}

async function checkShareableEventAndLiveTail(page) {
  log('Test tab: a shareable event and CloudWatch Logs Live Tail');
  await openTab(page, 'Test');
  await page.getByRole('button', { name: 'CloudWatch Logs Live Tail' }).click();
  const tailTable = page.getByRole('table', { name: 'Live Tail events' });
  await tailTable.waitFor();
  await page.getByText(/Live Tail session started/).waitFor();
  await page.getByText('Create new event', { exact: true }).click();
  await page.getByRole('radio', { name: 'Shareable' }).check();
  await page.getByPlaceholder('MyEventName').fill(shareableEventName);
  await replaceEditorText(page, 0, '{"source": "shareable smoke"}');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, `The test event "${shareableEventName}" was successfully saved.`);
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await expectText(page, /Executing function: succeeded/);
  await tailTable.getByText(codeMarker).first().waitFor({ timeout: POLL_TIMEOUT_MS });
  await screenshot(page, 'test-tab-shareable-live-tail');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByText('Live Tail session stopped.').waitFor();
}

async function addFunctionUrlWithCors(page) {
  log('Configuration: a public function URL with CORS');
  await openConfigurationSection(page, 'Function URL');
  await page.getByRole('button', { name: 'Create function URL' }).click();
  await page.getByRole('radio', { name: 'NONE' }).check();
  await page.getByRole('button', { name: 'Additional settings' }).click();
  await page
    .getByRole('checkbox', { name: 'Configure cross-origin resource sharing (CORS)' })
    .check();
  await page.getByRole('textbox', { name: 'Allow origin' }).fill(corsOrigin);
  await screenshot(page, 'function-url-cors-form');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('tab', { name: 'Configuration', exact: true }).waitFor();
  await expectText(page, corsOrigin);
  await screenshot(page, 'function-url-cors');
}

async function addAndDeleteIotTrigger(page, functionName) {
  log(`Configuration: add and delete an AWS IoT trigger on ${functionName}`);
  await openConfigurationSection(page, 'Triggers');
  await page.getByRole('button', { name: 'Add trigger' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Add trigger' }).waitFor();
  await selectTrigger(page, 'Trigger source').click();
  await page.getByRole('option', { name: /^AWS IoT/ }).click();
  await page.getByRole('textbox', { name: 'Rule name' }).fill(iotRuleName);
  await page.getByRole('textbox', { name: 'Rule query statement' }).fill("SELECT * FROM 'smoke/#'");
  await screenshot(page, 'add-trigger-iot');
  await page.getByRole('button', { name: 'Add', exact: true }).last().click();
  await expectText(page, `The trigger ${iotRuleName} was successfully added to function`);
  await page.getByRole('checkbox', { name: `Select ${iotRuleName}` }).check();
  await screenshot(page, 'triggers-iot');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText(page, 'The trigger was successfully deleted.');
}

async function checkVersionPage(page, functionName) {
  log('Version page: Monitor and the Configuration');
  await page.goto(`${BASE_URL}/lambda/functions/${functionName}/versions/1?tab=configure`);
  await page.getByRole('heading', { name: 'General configuration' }).waitFor();
  if ((await page.getByRole('button', { name: 'Edit', exact: true }).count()) > 0) {
    recordProblem('The version Configuration shows an Edit button.');
  }
  await screenshot(page, 'version-configuration');
  log("Version page: the version's own asynchronous invocation settings");
  await openConfigurationSection(page, 'Asynchronous invocation');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit asynchronous configuration' }).waitFor();
  await page.getByRole('link', { name: 'Version 1' }).waitFor();
  await chooseSelectOption(page, 'Retry attempts', '0');
  await screenshot(page, 'version-edit-async');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `${functionName}:1` }).waitFor();
  await openConfigurationSection(page, 'Triggers');
  await page.getByRole('button', { name: 'Add trigger' }).first().waitFor();
  await screenshot(page, 'version-triggers');
  await openTab(page, 'Monitor');
  await page.getByRole('heading', { name: 'CloudWatch metrics' }).waitFor();
  await page.getByRole('table', { name: 'Recent invocations' }).waitFor();
  await screenshot(page, 'version-monitor');
}

async function checkDurableExecutions(page) {
  log(`Durable executions of ${durableFunction}`);
  const created = await api('POST', '/lambda/functions', {
    functionName: durableFunction,
    runtime: 'python3.14',
    architecture: 'x86_64',
    executionRole: { type: 'create' },
    durable: { executionTimeout: 600, retentionPeriodInDays: 1 },
  });
  if (!created.ok) throw new Error(`Creating ${durableFunction} answered ${created.status}.`);
  await rememberRoleOf(durableFunction);
  const invoked = await api('POST', `/lambda/functions/${durableFunction}/invoke`, {
    payload: '{"name":"smoke"}',
  });
  if (!invoked.ok) throw new Error(`Invoking ${durableFunction} answered ${invoked.status}.`);
  await page.goto(`${BASE_URL}/lambda/functions/${durableFunction}?tab=durableExecutions`);
  const table = page.getByRole('table', { name: 'Durable executions' });
  const succeeded = table.getByText('Succeeded').first();
  await pollUntilVisible(
    page,
    succeeded,
    () => page.getByRole('button', { name: 'Refresh durable executions' }).click(),
    'A succeeded durable execution',
  );
  await screenshot(page, 'durable-executions');
  await table.getByRole('link').first().click();
  const history = page.getByRole('table', { name: 'Event history' });
  await history.getByText('Execution succeeded').waitFor();
  await screenshot(page, 'durable-execution');
}

async function checkSideNavigationPages(page) {
  log('Side navigation: Dashboard, Network connectors, Web Functions, MicroVM images, MicroVMs');
  const pages = [
    ['dashboard', /Dashboard/],
    ['network-connectors', /Network connectors/],
    ['web-functions', /Web Functions/],
    ['microvm-images', /MicroVM images/],
    ['microvms', /MicroVMs/],
  ];
  for (const [pagePath, heading] of pages) {
    await page.goto(`${BASE_URL}/lambda/${pagePath}`);
    await page.getByRole('heading', { level: 1, name: heading }).first().waitFor();
    await screenshot(page, pagePath);
  }
}

async function checkStateMachines(page, functionName) {
  log('Configuration: the state machines that call the function');
  await page.goto(
    `${BASE_URL}/lambda/functions/${functionName}?tab=configure&subtab=stateMachines`,
  );
  await expectText(page, 'No state machine calls this function.');
  const definition = JSON.stringify({
    StartAt: 'Call',
    States: {
      Call: {
        Type: 'Task',
        Resource: 'arn:aws:states:::lambda:invoke',
        Parameters: { FunctionName: functionName },
        End: true,
      },
    },
  });
  const roleResponse = await api('POST', '/stepfunctions/service-roles', {
    roleName: stateMachineName,
    stateMachineName,
    definition,
  });
  const { role } = await roleResponse.json();
  await api('POST', '/stepfunctions/state-machines', {
    name: stateMachineName,
    type: 'STANDARD',
    definition,
    roleArn: role.arn,
    logging: { level: 'OFF', includesExecutionData: false, logGroupName: null },
    isTracingEnabled: false,
    kmsKeyId: null,
  });
  await page.getByRole('button', { name: 'Refresh state machines' }).click();
  await page.getByRole('link', { name: stateMachineName }).waitFor();
  await screenshot(page, 'state-machines');
}

async function checkApplications(page) {
  log('Applications: a stack with a function, and the way to its resources');
  const stack = await createStack(
    applicationName,
    JSON.stringify({
      Description: 'Smoke test application',
      Resources: {
        Resize: {
          Type: 'AWS::Lambda::Function',
          Properties: {
            Runtime: 'nodejs22.x',
            Handler: 'index.handler',
            Role: sqsRoleArn,
            Code: { ZipFile: "exports.handler = async () => 'done';" },
          },
        },
      },
    }),
  );
  if (stack.status !== 'CREATE_COMPLETE') throw new Error(`The stack is ${stack.status}`);
  await page.goto(`${BASE_URL}/lambda/applications`);
  await page.getByRole('heading', { level: 1, name: /Applications/ }).waitFor();
  const link = page.getByRole('link', { name: applicationName });
  await link.waitFor();
  await screenshot(page, 'applications');
  await link.click();
  await page.getByRole('grid', { name: 'Resources' }).getByRole('link').first().waitFor();
}

async function deleteFunctionThroughDialog(page, functionName) {
  log(`Delete function ${functionName}`);
  await page.goto(`${BASE_URL}/lambda/functions/${functionName}`);
  await page.getByRole('heading', { level: 1, name: functionName }).waitFor();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete function' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('confirm').fill('confirm');
  await screenshot(page, 'delete-dialog');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /Event Functions/ }).waitFor();
  await expectText(page, `Function ${functionName} deleted successfully.`);
}

async function createSqsRole(iam) {
  await iam.send(
    new CreateRoleCommand({
      RoleName: sqsRoleName,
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
      RoleName: sqsRoleName,
      PolicyName: 'sqs-and-logs',
      PolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: [
              'sqs:ReceiveMessage',
              'sqs:DeleteMessage',
              'sqs:GetQueueAttributes',
              'logs:CreateLogGroup',
              'logs:CreateLogStream',
              'logs:PutLogEvents',
            ],
            Resource: '*',
          },
        ],
      }),
    }),
  );
}

/** Deletes a role with its inline and attached policies (and the attached customer policies). */
async function deleteRole(iam, roleName) {
  const inline = await iam.send(new ListRolePoliciesCommand({ RoleName: roleName }));
  for (const policyName of inline.PolicyNames ?? []) {
    await iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
  }
  const attached = await iam.send(new ListAttachedRolePoliciesCommand({ RoleName: roleName }));
  for (const policy of attached.AttachedPolicies ?? []) {
    await iam.send(
      new DetachRolePolicyCommand({ RoleName: roleName, PolicyArn: policy.PolicyArn }),
    );
    if (!policy.PolicyArn.startsWith('arn:aws:iam::aws:')) {
      await iam.send(new DeletePolicyCommand({ PolicyArn: policy.PolicyArn }));
    }
  }
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

const createdRoleNames = new Set([sqsRoleName]);

async function rememberRoleOf(functionName) {
  const response = await api('GET', `/lambda/functions/${functionName}`);
  if (!response.ok) return;
  const { function: detail } = await response.json();
  createdRoleNames.add(detail.role.split('/').pop());
}

/**
 * Deleting a function keeps its event source mappings, and a mapping that is still Creating or
 * Updating may refuse the delete, so this tries again until none is left.
 */
async function deleteMappingsOf(eventSourceArn) {
  const query = `eventSourceArn=${encodeURIComponent(eventSourceArn)}`;
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { eventSourceMappings } = await (
      await api('GET', `/lambda/event-source-mappings?${query}`)
    ).json();
    const remaining = eventSourceMappings.filter((mapping) => mapping.state !== 'Deleting');
    if (remaining.length === 0) return;
    for (const mapping of remaining) {
      await fetch(`${API_URL}/lambda/event-source-mappings/${mapping.uuid}`, { method: 'DELETE' });
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`The event source mappings of ${eventSourceArn} could not be deleted.`);
}

async function cleanUp(iam) {
  log('Cleaning up');
  await deleteMappingsOf(queueArn).catch((error) => problems.push(`clean-up: ${error.message}`));
  await api(
    'DELETE',
    `/lambda/functions/${nodeFunction}/shareable-test-events/${shareableEventName}`,
  ).catch(() => {});
  await deleteStacks(applicationName).catch(() => {});
  await api('DELETE', `/stepfunctions/state-machines/${stateMachineName}`).catch(() => {});
  await api('DELETE', `/stepfunctions/service-roles/${stateMachineName}`).catch(() => {});
  for (const functionName of [nodeFunction, pythonFunction, durableFunction]) {
    await rememberRoleOf(functionName).catch(() => {});
    await api('DELETE', `/lambda/functions/${functionName}`).catch(() => {});
    // Invocations create the function's log group, which DeleteFunction leaves behind
    await api(
      'DELETE',
      `/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${functionName}`)}`,
    ).catch(() => {});
  }
  for (const roleName of createdRoleNames) {
    await deleteRole(iam, roleName).catch(() => {});
  }
  await api('DELETE', `/sqs/queues/${queueName}`).catch(() => {});
}

async function run(iam) {
  log(`Creating queue ${queueName} and role ${sqsRoleName}`);
  await api('POST', '/sqs/queues', { name: queueName });
  await createSqsRole(iam);

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  // Copy policy writes to the clipboard, which a headless browser allows only when granted
  const page = await browser.newPage({
    ...PAGE_OPTIONS,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);

    await createFunction(page, pythonFunction, 'Python 3.13');
    await rememberRoleOf(pythonFunction);
    await editDeployAndTestCode(
      page,
      [
        'import json',
        '',
        'def lambda_handler(event, context):',
        `    print("${codeMarker}", json.dumps(event))`,
        "    return {'statusCode': 200, 'body': json.dumps('Hello from Python')}",
        '',
      ].join('\n'),
      codeMarker,
    );
    await addSqsTrigger(page, pythonFunction, { expectPermissionError: true });
    await checkMonitor(page);
    await checkMonitorLogTables(page, pythonFunction);

    await createFunction(page, nodeFunction, 'Node.js 22.x', sqsRoleArn);
    await editDeployAndTestCode(
      page,
      [
        'export const handler = async (event) => {',
        `  console.log('${codeMarker}', JSON.stringify(event));`,
        "  return { statusCode: 200, body: JSON.stringify('Hello from Node.js') };",
        '};',
        '',
      ].join('\n'),
      codeMarker,
    );
    await saveAndRunTestEvent(page);
    await checkShareableEventAndLiveTail(page);
    await editBasicSettings(page, nodeFunction);
    await editEnvironmentVariables(page);
    await managePermissions(page);
    await addFunctionUrlWithCors(page);
    await addAndDeleteIotTrigger(page, nodeFunction);
    await addSqsTrigger(page, nodeFunction, { expectPermissionError: false });
    await waitForTriggerDelivery(page, nodeFunction);
    await publishVersionAndAlias(page, nodeFunction);
    await checkVersionPage(page, nodeFunction);
    await checkDurableExecutions(page);
    await checkStateMachines(page, nodeFunction);
    await checkApplications(page);
    await checkSideNavigationPages(page);
    await deleteFunctionThroughDialog(page, nodeFunction);
    await deleteFunctionThroughDialog(page, pythonFunction);
  } catch (error) {
    await screenshot(page, 'failure').catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}

const iamClient = createIamClient();
try {
  await run(iamClient);
} catch (error) {
  problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  problems.push(...transientProblems);
} finally {
  await cleanUp(iamClient);
}

if (problems.length > 0) {
  console.error(`[lambda smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
