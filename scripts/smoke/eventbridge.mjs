// Browser smoke test for the EventBridge screens. Needs the API (8787), the web dev server (5173)
// and the emulator running. Usage: node scripts/smoke/eventbridge.mjs [screenshot directory]
//
// It creates its own Node.js Lambda function with the SDK, so that the rule can send the event to
// a queue (with a new role and an input transformer) and to the function, and checks both
// deliveries.
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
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

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const REGION = 'us-east-1';
const STEP_TIMEOUT_MS = 20_000;
const RECEIVE_WAIT_SECONDS = 5;
const FUNCTION_ACTIVE_ATTEMPTS = 40;
const LOG_POLL_ATTEMPTS = 40;
const POLL_INTERVAL_MS = 500;
const LOGS_POLICY_NAME = 'logs';
const EDITOR_SETTLE_MS = 600;
const WARM_UP_SETTLE_MS = 1500;
const VIEWPORT = { width: 1440, height: 1000 };
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'eventbridge');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const busName = `lc-eb-smoke-${suffix}`;
const queueName = `lc-eb-smoke-q-${suffix}`;
const ruleName = `lc-eb-smoke-rule-${suffix}`;
const functionName = `lc-eb-smoke-fn-${suffix}`;
const targetRoleName = `lc-eb-smoke-role-${suffix}`;
const eventSource = `lc-eb.smoke.${suffix}`;
const HANDLER_SOURCE =
  'export const handler = async (event) => { console.log(JSON.stringify(event)); return {}; };\n';

const sessionDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  new URL(EMULATOR_ENDPOINT).port,
);

function readEmulatorSession() {
  const credentials = readFileSync(path.join(sessionDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) => credentials.match(new RegExp(`${key}\\s*=\\s*(.+)`))?.[1]?.trim() ?? '';
  return {
    accessKeyId: value('aws_access_key_id'),
    secretAccessKey: value('aws_secret_access_key'),
    ca: readFileSync(path.join(sessionDirectory, 'ca.pem')),
  };
}

const session = readEmulatorSession();
const clientConfig = {
  endpoint: EMULATOR_ENDPOINT,
  region: REGION,
  credentials: { accessKeyId: session.accessKeyId, secretAccessKey: session.secretAccessKey },
  requestHandler: new NodeHttpHandler({ httpsAgent: new https.Agent({ ca: session.ca }) }),
};
const lambda = new LambdaClient(clientConfig);
const iam = new IAMClient(clientConfig);
// Since emulator release 1.0.1111 CreateFunction needs a role that exists and trusts Lambda
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
// The emulator writes a function's output to CloudWatch Logs only when its role allows it
const LOGS_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Action: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'],
      Resource: '*',
    },
  ],
});
const logGroupName = `/aws/lambda/${functionName}`;
const logGroupApiPath = `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`;

const problems = [];
/** Dev server reload errors; they only count as problems when the run fails. */
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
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
  console.log(`[eventbridge smoke] ${message}`);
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
 * Opens a page and reloads it once when the dev server was re-bundling its dependencies, so
 * only errors that survive the reload are counted.
 */
async function openPage(page, pagePath) {
  const transientErrorsBefore = transientErrorCount;
  await page.goto(`${BASE_URL}${pagePath}`);
  await page.waitForLoadState('networkidle').catch(() => {});
  if (transientErrorCount === transientErrorsBefore) return;

  log(`Reloading ${pagePath} after a dev server re-bundle`);
  transientProblems.length = 0;
  await page.reload();
  await page.waitForLoadState('networkidle').catch(() => {});
}

/** Visits every lazily loaded page once so Vite bundles them before the real run starts. */
async function warmUp(page) {
  isWarmingUp = true;
  const warmUpPaths = [
    '/eventbridge/event-buses',
    '/eventbridge/event-buses/create',
    '/eventbridge/event-buses/send-events',
    '/eventbridge/event-buses/default',
    '/eventbridge/rules',
    '/eventbridge/rules/create',
    '/eventbridge/rules/default/lc-eb-warm-up-missing',
    '/eventbridge/rules/default/lc-eb-warm-up-missing/edit',
  ];
  try {
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
    // Send events pulls in the lazily loaded code editor
    await page.goto(`${BASE_URL}/eventbridge/event-buses/send-events`);
    await page.locator('.ace_editor').first().waitFor({ timeout: STEP_TIMEOUT_MS });
  } catch (error) {
    log(`Warm-up step skipped: ${error instanceof Error ? error.message.split('\n')[0] : error}`);
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
}

async function chooseSelectOption(page, selectName, optionLabel) {
  await page.getByRole('button', { name: selectName }).click();
  await page.getByRole('option', { name: optionLabel, exact: true }).click();
}

/** Replaces the text of the nth code editor through ace, which avoids its bracket pairing. */
async function setEditorText(page, editorIndex, text) {
  const editor = page.locator('.ace_editor').nth(editorIndex);
  await editor.waitFor({ timeout: STEP_TIMEOUT_MS });
  await editor.evaluate((element, value) => {
    element.env.editor.setValue(value, 1);
  }, text);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function expectText(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function confirmTypedDeletion(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function createEventBus(page) {
  log(`Creating event bus ${busName}`);
  await openPage(page, `/eventbridge/event-buses`);
  await page.getByRole('link', { name: 'default', exact: true }).waitFor();
  await screenshot(page, 'event-buses');
  await page.getByRole('button', { name: 'Create event bus' }).click();
  await page.getByPlaceholder('Enter event bus name').fill(busName);
  await page.getByRole('textbox', { name: /Description/ }).fill('Created by the smoke test');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('purpose');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'create-event-bus-filled');
  await page.getByRole('button', { name: 'Create event bus' }).last().click();
  await page
    .getByRole('heading', { level: 1, name: busName })
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await expectText(page, `Event bus ${busName} was created successfully.`);
  await screenshot(page, 'event-bus-detail');
}

async function createQueue() {
  log(`Creating queue ${queueName}`);
  await api('POST', '/sqs/queues', { name: queueName });
}

/** A function that logs every event it gets, with a role of the same name. */
async function createFunction() {
  log(`Creating Lambda function ${functionName} with the SDK`);
  const { Role: role } = await iam.send(
    new CreateRoleCommand({
      RoleName: functionName,
      AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY,
    }),
  );
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: functionName,
      PolicyName: LOGS_POLICY_NAME,
      PolicyDocument: LOGS_POLICY,
    }),
  );
  await lambda.send(
    new CreateFunctionCommand({
      FunctionName: functionName,
      Runtime: 'nodejs22.x',
      Role: role?.Arn,
      Handler: 'index.handler',
      Code: { ZipFile: zipSync({ 'index.mjs': strToU8(HANDLER_SOURCE) }) },
    }),
  );
  for (let attempt = 0; attempt < FUNCTION_ACTIVE_ATTEMPTS; attempt += 1) {
    const configuration = await lambda.send(
      new GetFunctionConfigurationCommand({ FunctionName: functionName }),
    );
    if (configuration.State === 'Active') return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Function ${functionName} did not become Active`);
}

async function createRule(page) {
  log(`Creating rule ${ruleName}`);
  await openPage(page, `/eventbridge/rules?bus=${busName}`);
  await expectText(page, 'No rules');
  await screenshot(page, 'rules-empty');
  await page.getByRole('button', { name: 'Create rule' }).first().click();

  await page.getByPlaceholder('Enter rule name').fill(ruleName);
  await page.getByRole('textbox', { name: /Description/ }).fill('Routes smoke events');
  await screenshot(page, 'wizard-step-1');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  // Step 2: the sample event comes first, then the pattern
  await setEditorText(page, 1, JSON.stringify({ source: [eventSource] }, null, 2));
  await page.getByRole('button', { name: 'Test pattern' }).click();
  await expectText(page, "Sample event didn't match the event pattern.");
  await setEditorText(
    page,
    0,
    JSON.stringify({ source: eventSource, 'detail-type': 'SmokeTest', detail: {} }, null, 2),
  );
  await page.getByRole('button', { name: 'Test pattern' }).click();
  await expectText(page, 'Sample event matched the event pattern.');
  await screenshot(page, 'wizard-step-2-test-matched');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await chooseSelectOption(page, /Target type 1/, 'SQS queue');
  await page.getByRole('combobox', { name: 'SQS queue' }).fill(queueName);
  await page.getByRole('option', { name: new RegExp(`:${queueName}$`) }).click();
  await page.getByRole('checkbox', { name: /Use execution role/ }).check();
  await page.getByRole('textbox', { name: 'Service role name' }).fill(targetRoleName);
  await page.getByRole('button', { name: 'Additional settings' }).click();
  await chooseSelectOption(page, /Configure target input/, 'Input transformer');
  await setEditorText(page, 0, JSON.stringify({ run: '$.detail.run' }, null, 2));
  await setEditorText(page, 1, '{"run": <run>, "rule": <aws.events.rule-name>}');
  await screenshot(page, 'wizard-step-3-transformer');
  await page.getByRole('button', { name: 'Add another target' }).click();
  await chooseSelectOption(page, /Target type 2/, 'Lambda function');
  await page.getByRole('combobox', { name: 'Lambda function' }).fill(functionName);
  await page.getByRole('option', { name: new RegExp(`:${functionName}$`) }).click();
  await screenshot(page, 'wizard-step-3');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { name: 'Step 3: Select target(s)' }).waitFor();
  await page.getByText(functionName, { exact: true }).first().waitFor();
  await screenshot(page, 'wizard-step-5-review');
  await page.getByRole('button', { name: 'Create rule', exact: true }).click();

  await page
    .getByRole('heading', { level: 1, name: ruleName })
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await expectText(page, `Rule ${ruleName} was created successfully.`);
  await page.getByRole('tab', { name: 'Targets' }).click();
  await page.getByText(queueName, { exact: true }).first().waitFor();
  await page.getByText(functionName, { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Additional settings of Target1' }).click();
  await page.getByRole('link', { name: targetRoleName }).waitFor();
  await screenshot(page, 'rule-detail-targets');
}

async function sendEvent(page, runId) {
  log('Sending an event');
  await openPage(page, `/eventbridge/event-buses/send-events?bus=${busName}`);
  await page.getByPlaceholder('my.application').fill(eventSource);
  await page.getByPlaceholder('MyDetailType').fill('SmokeTest');
  await setEditorText(page, 0, JSON.stringify({ run: runId }));
  await screenshot(page, 'send-events-filled');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expectText(page, '1 event sent.');
  await page.getByText('Sent', { exact: true }).first().waitFor();
  await screenshot(page, 'send-events-result');
}

async function expectEventInQueue(runId) {
  log('Checking that the event reached the queue');
  const response = await api('POST', `/sqs/queues/${queueName}/receive`, {
    maxMessages: 10,
    waitTimeSeconds: RECEIVE_WAIT_SECONDS,
  });
  const { messages } = await response.json();
  // What the input transformer makes of the event
  const delivered = messages.some((message) => {
    const body = JSON.parse(message.body);
    return body.run === runId && body.rule === ruleName;
  });
  if (!delivered) {
    throw new Error(`The event ${runId} did not reach ${queueName}.`);
  }
}

/** The function logs each event it gets; its output reaches CloudWatch Logs shortly after. */
async function expectEventInFunctionLogs(runId) {
  log('Checking that the event reached the Lambda function');
  for (let attempt = 0; attempt < LOG_POLL_ATTEMPTS; attempt += 1) {
    const response = await fetch(`${API_URL}${logGroupApiPath}/events`);
    if (response.ok) {
      const { events } = await response.json();
      if (events.some((event) => event.message.includes(runId))) return;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`The event ${runId} did not reach ${functionName}.`);
}

async function toggleRule(page) {
  log('Disabling and enabling the rule');
  await openPage(page, `/eventbridge/rules/${busName}/${ruleName}`);
  await page.getByRole('button', { name: 'Disable', exact: true }).click();
  await expectText(page, `Rule ${ruleName} was disabled.`);
  await page.getByRole('button', { name: 'Enable', exact: true }).waitFor();
  await screenshot(page, 'rule-disabled');
  await page.getByRole('button', { name: 'Enable', exact: true }).click();
  await expectText(page, `Rule ${ruleName} was enabled.`);
  await page.getByRole('button', { name: 'Disable', exact: true }).waitFor();
}

async function deleteRuleAndBus(page) {
  log('Deleting the rule and the event bus');
  await openPage(page, `/eventbridge/rules/${busName}/${ruleName}`);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDeletion(page, 'Delete rule');
  await page.waitForURL(`**/eventbridge/rules?bus=${busName}`, { timeout: STEP_TIMEOUT_MS });
  await expectText(page, `Rule ${ruleName} was deleted.`);
  await expectText(page, 'No rules');
  await screenshot(page, 'rule-deleted');

  await openPage(page, `/eventbridge/event-buses/${busName}`);
  await page.getByRole('heading', { level: 1, name: busName }).waitFor();
  await page.getByText('No rules', { exact: true }).waitFor({ timeout: STEP_TIMEOUT_MS });
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDeletion(page, 'Delete event bus');
  await page.waitForURL('**/eventbridge/event-buses', { timeout: STEP_TIMEOUT_MS });
  await expectText(page, `Event bus ${busName} was deleted.`);
  await page.getByRole('link', { name: 'default', exact: true }).waitFor();
  await page
    .getByRole('link', { name: busName, exact: true })
    .waitFor({ state: 'detached', timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'event-bus-deleted');
}

async function cleanUp() {
  // Each call answers 404 when the walk already removed the resource
  await api('DELETE', `/eventbridge/buses/${busName}/rules/${ruleName}`).catch(() => {});
  await api('DELETE', `/eventbridge/buses/${busName}`).catch(() => {});
  await api('DELETE', `/sqs/queues/${queueName}`).catch(() => {});
  await api('DELETE', `/iam/roles/${targetRoleName}`).catch(() => {});
  await lambda.send(new DeleteFunctionCommand({ FunctionName: functionName })).catch(() => {});
  await iam
    .send(new DeleteRolePolicyCommand({ RoleName: functionName, PolicyName: LOGS_POLICY_NAME }))
    .catch(() => {});
  await iam.send(new DeleteRoleCommand({ RoleName: functionName })).catch(() => {});
  await api('DELETE', logGroupApiPath).catch(() => {});
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  watchPage(page);
  let failure;
  try {
    await warmUp(page);
    await createFunction();
    await createEventBus(page);
    await createQueue();
    await createRule(page);
    const runId = `run-${suffix}`;
    await sendEvent(page, runId);
    await expectEventInQueue(runId);
    await expectEventInFunctionLogs(runId);
    await toggleRule(page);
    await deleteRuleAndBus(page);
    await api('DELETE', `/sqs/queues/${queueName}`);
  } catch (error) {
    failure = error;
    await screenshot(page, 'failure').catch(() => {});
  } finally {
    await cleanUp();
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
