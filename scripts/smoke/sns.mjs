// Browser smoke test for the SNS screens. Needs the API (8787), the web dev server (5173) and
// the emulator running. Usage: node scripts/smoke/sns.mjs [screenshot directory]
//
// It creates a queue without an access policy and its own Node.js Lambda function with the SDK,
// subscribes both with the form's "Allow this topic" boxes and checks both deliveries.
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
const ACCOUNT_ID = '000000000000';
const STEP_TIMEOUT_MS = 20_000;
const POLL_TIMEOUT_MS = 45_000;
const FUNCTION_ACTIVE_ATTEMPTS = 40;
const LOG_POLL_ATTEMPTS = 40;
const POLL_INTERVAL_MS = 500;
const LOGS_POLICY_NAME = 'logs';
const EDITOR_SETTLE_MS = 600;
const VIEWPORT = { width: 1440, height: 1000 };
const COLLAPSED_SECTIONS = [
  /^Encryption/,
  /^Access policy/,
  /^Delivery policy/,
  /^Message delivery status logging/,
  /^Tags/,
];
// Firebase accepts only keys of this form
const FIREBASE_API_KEY = `AIza${'x'.repeat(35)}`;
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'sns');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const topicName = `lc-sns-smoke-${suffix}`;
const queueName = `lc-sns-smoke-q-${suffix}`;
const topicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:${topicName}`;
const applicationArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:app/GCM/${topicName}`;
const queueArn = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${queueName}`;
const messageBody = `Hello from the SNS smoke test ${suffix}`;
const functionName = `lc-sns-smoke-fn-${suffix}`;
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
  console.log(`[sns smoke] ${message}`);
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

async function expectChecked(page, checkboxName) {
  if (!(await page.getByRole('checkbox', { name: checkboxName }).isChecked())) {
    throw new Error(`"${checkboxName}" should be checked by default`);
  }
}

function watchForProblems(page) {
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

/** Opens a page and reloads it once when the dev server was re-bundling its dependencies. */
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

/**
 * Loads every SNS route once, plus the lazy code editor, so that any dependency re-bundling
 * happens before the measured run. Errors here are ignored: the detail pages get a made-up ARN.
 */
async function warmUp(page) {
  const missingTopicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:lc-sns-warm-up-missing`;
  const missingSubscriptionArn = `${missingTopicArn}:00000000-0000-0000-0000-000000000000`;
  const warmUpPaths = [
    '/sns/topics',
    '/sns/topics/create',
    `/sns/topics/${encodeURIComponent(missingTopicArn)}`,
    `/sns/topics/${encodeURIComponent(missingTopicArn)}/edit`,
    `/sns/topics/${encodeURIComponent(missingTopicArn)}/publish`,
    '/sns/subscriptions',
    `/sns/subscriptions/${encodeURIComponent(missingSubscriptionArn)}`,
    `/sns/subscriptions/${encodeURIComponent(missingSubscriptionArn)}/edit`,
    `/sqs/queues/${queueName}/send-receive`,
    '/sns/dashboard',
    '/sns/mobile/push-notifications/create',
    '/sns/mobile/text-messaging/edit',
    '/sns/subscriptions/create',
  ];

  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
    // The filter policy editor pulls in the lazily loaded code editor
    await page.getByRole('button', { name: /^Subscription filter policy/ }).click();
    await page.getByRole('checkbox', { name: /Subscription filter policy/ }).check();
    await page.locator('.ace_editor').first().waitFor();
  } catch (error) {
    log(`Warm-up step skipped: ${error instanceof Error ? error.message.split('\n')[0] : error}`);
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
}

async function chooseSelectOption(page, selectLabel, optionLabel) {
  await page.getByRole('button', { name: selectLabel }).click();
  await page.getByRole('option', { name: optionLabel, exact: true }).click();
}

async function typeIntoCodeEditor(page, editorIndex, text) {
  const editor = page.locator('.ace_editor').nth(editorIndex);
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  // Typing key by key races ace's live autocompletion, which swallows some keys
  await page.keyboard.insertText(text);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function createTopic(page) {
  log('Topics list');
  await openPage(
    page,
    `${BASE_URL}/sns/topics`,
    page.getByRole('heading', { level: 1, name: /Topics/ }),
  );
  await screenshot(page, 'topics-list');

  log(`Create Standard topic ${topicName}`);
  await page.getByRole('button', { name: 'Create topic' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create topic' }).waitFor();
  await screenshot(page, 'create-topic-fifo-default');
  await page.getByRole('radio', { name: /^Standard/ }).click();
  await page.getByPlaceholder('MyTopic', { exact: true }).fill(topicName);
  await page.getByPlaceholder('My Topic', { exact: true }).fill('Smoke');
  for (const section of COLLAPSED_SECTIONS) {
    await page.getByRole('button', { name: section }).first().click();
  }
  await page.getByRole('checkbox', { name: /^Amazon SQS/ }).check();
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('purpose');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'create-topic-standard-filled');
  await page.getByRole('button', { name: 'Create topic', exact: true }).last().click();
  await page
    .getByRole('heading', { level: 1, name: topicName })
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await expectFlash(page, `Topic ${topicName} created successfully.`);
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByText(topicName)
    .first()
    .waitFor();
  if (!(await page.title()).startsWith(`${topicName} | Topics`)) {
    throw new Error(`Unexpected document title: ${await page.title()}`);
  }
  await screenshot(page, 'topic-detail');
}

async function visitTopicTabs(page) {
  const tabs = [
    'Access policy',
    'Delivery policy (HTTP/S)',
    'Delivery status logging',
    'Encryption',
    'Tags',
    'Integrations',
  ];
  for (const tab of tabs) {
    log(`Topic tab ${tab}`);
    await page.getByRole('tab', { name: tab }).click();
    await page.getByRole('tabpanel').getByRole('heading', { level: 2 }).first().waitFor();
    await screenshot(page, `topic-tab-${tab.replace(/\W+/g, '-').toLowerCase()}`);
  }
  await page.getByRole('tab', { name: 'Subscriptions' }).click();
}

async function createSubscription(page) {
  log('Create SQS subscription from the topic page');
  await page.getByRole('button', { name: 'Create subscription' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create subscription' }).waitFor();
  const topicInput = page.getByRole('combobox', { name: /Topic ARN|Enter topic/ });
  if ((await topicInput.inputValue()) !== topicArn) {
    throw new Error(`Topic ARN was not prefilled: ${await topicInput.inputValue()}`);
  }
  await chooseSelectOption(page, /^Protocol/, 'Amazon SQS');
  const endpointInput = page.getByRole('combobox', { name: 'Endpoint' });
  await endpointInput.fill(queueArn);
  await page.keyboard.press('Escape');
  // The queue has no access policy: this box is what lets the topic deliver to it
  await expectChecked(page, /Allow this topic to send messages to the queue/);
  await screenshot(page, 'create-subscription-filled');
  await page.getByRole('button', { name: 'Create subscription', exact: true }).last().click();
  await expectFlash(page, `Subscription to ${topicName} created successfully.`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.getByText(queueArn).first().waitFor({ timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'subscription-detail');
}

async function createLambdaSubscription(page) {
  log('Create Lambda subscription with the function picker');
  await openPage(
    page,
    `${BASE_URL}/sns/subscriptions/create?topicArn=${encodeURIComponent(topicArn)}`,
    page.getByRole('heading', { level: 1, name: 'Create subscription' }),
  );
  await chooseSelectOption(page, /^Protocol/, 'AWS Lambda');
  await page.getByRole('combobox', { name: 'Endpoint' }).fill(functionName);
  await page.getByRole('option', { name: new RegExp(`^${functionName}`) }).click();
  await expectChecked(page, /Allow this topic to invoke the function/);
  await screenshot(page, 'create-lambda-subscription-filled');
  await page.getByRole('button', { name: 'Create subscription', exact: true }).last().click();
  await expectFlash(page, `Subscription to ${topicName} created successfully.`);
  await page.getByText(`function:${functionName}`).first().waitFor({ timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'lambda-subscription-detail');
}

async function publishMessage(page) {
  log('Publish a message');
  await openPage(
    page,
    `${BASE_URL}/sns/topics/${encodeURIComponent(topicArn)}`,
    page.getByRole('heading', { level: 1, name: topicName }),
  );
  await page.getByRole('button', { name: 'Publish message' }).click();
  await page.getByRole('heading', { level: 1, name: 'Publish message to topic' }).waitFor();
  await page.getByPlaceholder('Enter message subject').fill('Smoke subject');
  await page.locator('.ace_editor').first().waitFor({ timeout: STEP_TIMEOUT_MS });
  await typeIntoCodeEditor(page, 0, messageBody);
  await chooseSelectOption(page, 'Attribute type 1', 'String');
  await page.getByPlaceholder('Enter attribute name').fill('source');
  await page.getByPlaceholder('value or ["value1", "value2"]').fill('smoke');
  await screenshot(page, 'publish-filled');
  await page.getByRole('button', { name: 'Publish message', exact: true }).last().click();
  await expectFlash(page, `Message published to topic ${topicName} successfully.`);
  await page.getByRole('heading', { level: 1, name: topicName }).waitFor();
  await screenshot(page, 'published');
}

async function confirmDelivery(page) {
  log('Poll the queue in the SQS send and receive page');
  await openPage(
    page,
    `${BASE_URL}/sqs/queues/${queueName}/send-receive`,
    page.getByRole('heading', { level: 1, name: 'Send and receive messages' }),
  );
  await page.getByRole('button', { name: 'Poll for messages' }).first().click();
  await page
    .getByRole('heading', { name: /Messages\s*\(1\)/ })
    .waitFor({ timeout: POLL_TIMEOUT_MS });
  await screenshot(page, 'queue-received');
  const stopButton = page.getByRole('button', { name: 'Stop polling' });
  if (await stopButton.isEnabled()) await stopButton.click();

  // The UI holds the message in flight, so the body is checked through its details view
  await page
    .getByRole('checkbox', { name: /Select/ })
    .last()
    .check();
  await page.getByRole('button', { name: 'View details' }).click();
  await page.getByText(messageBody, { exact: false }).first().waitFor({ timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'queue-message-details');
  await page.keyboard.press('Escape');
}

/** The function logs each event it gets; its output reaches CloudWatch Logs shortly after. */
async function confirmFunctionDelivery() {
  log('Check that the message reached the Lambda function');
  for (let attempt = 0; attempt < LOG_POLL_ATTEMPTS; attempt += 1) {
    const response = await fetch(`${API_URL}${logGroupApiPath}/events`);
    if (response.ok) {
      const { events } = await response.json();
      if (events.some((event) => event.message.includes(messageBody))) return;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`The message did not reach ${functionName}.`);
}

async function visitDashboard(page) {
  log('Dashboard');
  await openPage(
    page,
    `${BASE_URL}/sns/dashboard`,
    page.getByRole('heading', { level: 1, name: 'Dashboard' }),
  );
  await page.getByRole('link', { name: /^Topics: [1-9]/ }).waitFor();
  await screenshot(page, 'dashboard');
}

async function managePlatformApplication(page) {
  log(`Create platform application ${topicName}`);
  await openPage(
    page,
    `${BASE_URL}/sns/mobile/push-notifications/create`,
    page.getByRole('heading', { level: 1, name: 'Create platform application' }),
  );
  await page.getByLabel('Application name').fill(topicName);
  await page.getByRole('radio', { name: 'Key', exact: true }).check();
  await page.getByLabel('API key').fill(FIREBASE_API_KEY);
  await screenshot(page, 'create-platform-application');
  await page.getByRole('button', { name: 'Create platform application' }).click();
  await expectFlash(page, `Platform application ${topicName} created successfully.`);

  log('Add a device endpoint');
  await page.getByRole('button', { name: 'Create application endpoint' }).click();
  const endpointModal = page.getByRole('dialog');
  await endpointModal.getByLabel('Device token').fill('smoke-device');
  await endpointModal.getByRole('button', { name: 'Create application endpoint' }).click();
  await page.getByText('smoke-device', { exact: true }).waitFor();
  await screenshot(page, 'platform-application');

  log('Delete the platform application');
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const deleteModal = page.getByRole('dialog');
  await deleteModal.getByPlaceholder('delete').fill('delete');
  await deleteModal.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Platform application ${topicName} was deleted.`);
}

async function visitTextMessaging(page) {
  log('Text messaging preferences');
  await openPage(
    page,
    `${BASE_URL}/sns/mobile/text-messaging`,
    page.getByRole('heading', { level: 2, name: 'Text messaging preferences' }),
  );
  await screenshot(page, 'text-messaging');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit text messaging preferences' }).waitFor();
  await screenshot(page, 'edit-text-messaging');
}

async function deleteSubscription(page) {
  log('Delete the subscription from the Subscriptions list');
  await openPage(
    page,
    `${BASE_URL}/sns/subscriptions`,
    page.getByRole('heading', { level: 1, name: /Subscriptions/ }),
  );
  const row = page.getByRole('row').filter({ hasText: queueArn });
  await row.waitFor({ timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'subscriptions-list');
  await row.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'deleted successfully');
}

async function deleteTopic(page) {
  log('Delete the topic from the Topics list');
  const topicRadio = page.getByRole('radio', { name: `Select ${topicName}` });
  await openPage(page, `${BASE_URL}/sns/topics`, topicRadio);
  await topicRadio.check();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const modal = page.getByRole('dialog');
  await modal.getByPlaceholder('delete me').fill('delete me');
  await screenshot(page, 'delete-topic-modal');
  await modal.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Topic ${topicName} deleted successfully.`);
  await page.getByRole('link', { name: topicName }).waitFor({ state: 'detached' });
}

async function cleanUp() {
  await api('DELETE', `/sns/topics/${encodeURIComponent(topicArn)}`).catch(() => {});
  await api('DELETE', `/sqs/queues/${queueName}`).catch(() => {});
  await api('DELETE', `/sns/platform-applications/${encodeURIComponent(applicationArn)}`).catch(
    () => {},
  );
  await lambda.send(new DeleteFunctionCommand({ FunctionName: functionName })).catch(() => {});
  await iam
    .send(new DeleteRolePolicyCommand({ RoleName: functionName, PolicyName: LOGS_POLICY_NAME }))
    .catch(() => {});
  await iam.send(new DeleteRoleCommand({ RoleName: functionName })).catch(() => {});
  await api('DELETE', logGroupApiPath).catch(() => {});
}

async function run() {
  log(`Creating queue ${queueName} through the API, without an access policy`);
  await api('POST', '/sqs/queues', { name: queueName });
  await createFunction();

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await createTopic(page);
    await visitTopicTabs(page);
    await createSubscription(page);
    await createLambdaSubscription(page);
    await publishMessage(page);
    await confirmDelivery(page);
    await confirmFunctionDelivery();
    await visitDashboard(page);
    await managePlatformApplication(page);
    await visitTextMessaging(page);
    await deleteSubscription(page);
    await deleteTopic(page);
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
  // A failed run may come from a dev server reload, so those errors are shown with it
  problems.push(...transientProblems);
} finally {
  await cleanUp();
}

if (problems.length > 0) {
  console.error(`[sns smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
