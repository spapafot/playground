// Browser smoke test for the SQS queue page: the tabs that reach other services (Monitoring, SNS
// subscriptions, Lambda triggers) and the dead-letter queue redrive. Needs the API (8787), the web dev server (5173) and the
// emulator running. Usage: node scripts/smoke/sqs.mjs [screenshot directory]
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

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const REGION = 'us-east-1';
const ACCOUNT_ID = '000000000000';
const STEP_TIMEOUT_MS = 30_000;
const POLL_TIMEOUT_MS = 45_000;
const POLL_INTERVAL_MS = 2000;
const VIEWPORT = { width: 1440, height: 1000 };
const SENT_MESSAGES = 2;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
// The run first configures a trigger for a function whose role cannot read the queue
const EXPECTED_API_ERRORS = [
  {
    method: 'POST',
    pattern: /\/api\/lambda\/functions\/[^/]+\/event-source-mappings$/,
    status: 400,
  },
];

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  new URL(EMULATOR_ENDPOINT).port,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'sqs');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const queueName = `lc-lw-a-smoke-q-${suffix}`;
const queueArn = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${queueName}`;
const deadLetterQueueName = `lc-evt-smoke-dlq-${suffix}`;
const failingQueueName = `lc-evt-smoke-failing-${suffix}`;
const topicName = `lc-lw-a-smoke-topic-${suffix}`;
const topicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:${topicName}`;
// A function whose default role only writes logs, and one whose role may also read the queue
const plainFunction = `lc-lw-a-smoke-plain-${suffix}`;
const workerFunction = `lc-lw-a-smoke-worker-${suffix}`;
const sqsRoleName = `lc-lw-a-smoke-sqs-role-${suffix}`;
const sqsRoleArn = `arn:aws:iam::${ACCOUNT_ID}:role/${sqsRoleName}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[sqs smoke] ${message}`);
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
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

function isExpectedApiError(method, url, status) {
  return EXPECTED_API_ERRORS.some(
    (expected) =>
      expected.method === method && expected.status === status && expected.pattern.test(url),
  );
}

function watchForProblems(page) {
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // The browser logs every failed fetch; the response handler below judges those
    if (/Failed to load resource/.test(text)) return;
    recordProblem(`console error: ${text}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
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

/** Loads every page the run opens once, so that dependency re-bundling happens before it. */
async function warmUp(page) {
  const queuePath = `/sqs/queues/${queueName}`;
  const warmUpPaths = [
    `${queuePath}?tab=monitoring`,
    `${queuePath}?tab=sns-subscriptions`,
    `${queuePath}?tab=lambda-triggers`,
    `${queuePath}/subscribe-to-sns-topic`,
    `${queuePath}/configure-lambda-trigger`,
    `${queuePath}/dlq-redrive`,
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

async function openQueueTab(page, tabName) {
  await openPage(
    page,
    `${BASE_URL}/sqs/queues/${queueName}`,
    page.getByRole('heading', { level: 1, name: queueName }),
  );
  await page.getByRole('tab', { name: tabName, exact: true }).click();
}

async function pollUntil(check, failure) {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(failure);
}

async function checkMonitoring(page) {
  log('Monitoring: the queue metrics reach the graphs');
  await openQueueTab(page, 'Monitoring');
  const sentWidget = page.getByRole('region', { name: 'Number Of Messages Sent', exact: true });
  await sentWidget.waitFor();
  const legend = sentWidget.getByText('NumberOfMessagesSent').first();
  await pollUntil(async () => {
    if (await legend.isVisible()) return true;
    await page.getByRole('button', { name: 'Refresh metrics' }).click();
    return false;
  }, 'No NumberOfMessagesSent data reached the Monitoring graphs.');
  await page.getByRole('region', { name: 'Sent Message Size', exact: true }).waitFor();
  await screenshot(page, 'monitoring');
}

async function subscribeToTopic(page) {
  log('SNS subscriptions: subscribe the queue to a topic');
  await openQueueTab(page, 'SNS subscriptions');
  const table = page.getByRole('table', { name: 'SNS subscriptions' });
  await table.getByText('No SNS subscriptions').waitFor();
  await table.getByRole('button', { name: 'Subscribe to Amazon SNS topic' }).click();
  await page.getByRole('heading', { level: 1, name: 'Subscribe to Amazon SNS topic' }).waitFor();
  // A select's accessible name is its label followed by the chosen option
  await page.getByRole('button', { name: /^Amazon SNS topic/ }).click();
  await page.getByRole('option', { name: new RegExp(topicName) }).click();
  await screenshot(page, 'subscribe-to-topic');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, `Queue ${queueName} was subscribed to the topic ${topicName}.`);
  await table.getByRole('link', { name: topicArn, exact: true }).waitFor();
  await screenshot(page, 'sns-subscriptions');

  log('The topic delivers to the queue, so the subscribe added the queue policy statement');
  const before = await queueMessageCount();
  await api('POST', `/sns/topics/${encodeURIComponent(topicArn)}/publish`, {
    message: `{"smoke":"${suffix}"}`,
  });
  await pollUntil(
    async () => (await queueMessageCount()) > before,
    'The message published to the topic did not reach the queue.',
  );
}

async function queueMessageCount() {
  const { queue } = await (await api('GET', `/sqs/queues/${queueName}`)).json();
  return queue.messagesAvailable + queue.messagesInFlight;
}

async function chooseFunction(page, functionName) {
  await page.getByRole('combobox', { name: /Lambda function/ }).fill(functionName);
  await page.keyboard.press('Escape');
}

async function configureLambdaTrigger(page) {
  log('Lambda triggers: a function whose role cannot read the queue is refused');
  await openQueueTab(page, 'Lambda triggers');
  const table = page.getByRole('table', { name: 'Lambda triggers' });
  await table.getByText('No Lambda triggers').waitFor();
  await table.getByRole('button', { name: 'Configure Lambda function trigger' }).click();
  await page
    .getByRole('heading', { level: 1, name: 'Configure Lambda function trigger' })
    .waitFor();
  await chooseFunction(page, plainFunction);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(page, "The function's execution role can't read this queue");
  await expectText(page, /does not have permissions to call ReceiveMessage/);
  await screenshot(page, 'configure-trigger-permission-error');

  log('Lambda triggers: configure a function whose role can read the queue');
  await chooseFunction(page, workerFunction);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(
    page,
    `Lambda function ${workerFunction} was configured to process messages from queue ${queueName}.`,
  );
  const functionArn = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:${workerFunction}`;
  await table.getByRole('link', { name: functionArn, exact: true }).waitFor();
  await screenshot(page, 'lambda-triggers');
  await table.getByRole('link', { name: functionArn, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: workerFunction }).waitFor();
}

/** A queue whose one message failed and moved to its dead-letter queue. */
async function createFailedMessage() {
  await api('POST', '/sqs/queues', { name: deadLetterQueueName });
  await api('POST', '/sqs/queues', {
    name: failingQueueName,
    attributes: {
      RedrivePolicy: JSON.stringify({
        deadLetterTargetArn: `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${deadLetterQueueName}`,
        maxReceiveCount: 1,
      }),
    },
  });
  await api('POST', `/sqs/queues/${failingQueueName}/messages`, { body: '{"retry":true}' });
  // The second receive finds the message over its maximum receives and moves it
  for (let receive = 0; receive < 2; receive += 1) {
    await api('POST', `/sqs/queues/${failingQueueName}/receive`, { visibilityTimeout: 0 });
  }
}

async function redriveDeadLetterQueue(page) {
  log('Dead-letter queue redrive: move the failed message back to its source queue');
  await createFailedMessage();
  await openPage(
    page,
    `${BASE_URL}/sqs/queues/${deadLetterQueueName}`,
    page.getByRole('heading', { level: 1, name: deadLetterQueueName }),
  );
  await page.getByRole('button', { name: 'Start DLQ redrive' }).first().click();
  await expectText(page, `Messages go back to the queue they came from: ${failingQueueName}.`);
  await screenshot(page, 'start-redrive');
  await page.getByRole('button', { name: 'Redrive messages', exact: true }).click();
  await expectText(page, `Started the redrive from queue ${deadLetterQueueName}.`);
  const table = page.getByRole('table', { name: 'Dead-letter queue redrive tasks' });
  await table.getByText('Completed').waitFor();
  await table.getByText('1 of 1').waitFor();
  await screenshot(page, 'redrive-tasks');
  const { queue } = await (await api('GET', `/sqs/queues/${failingQueueName}`)).json();
  if (queue.messagesAvailable !== 1) {
    throw new Error('The redriven message did not return to its source queue.');
  }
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

async function setUp(iam) {
  log(`Creating queue ${queueName}, topic ${topicName}, role ${sqsRoleName} and two functions`);
  await api('POST', '/sqs/queues', { name: queueName });
  await api('POST', '/sns/topics', { name: topicName });
  await createSqsRole(iam);
  await api('POST', '/lambda/functions', {
    functionName: plainFunction,
    runtime: 'nodejs22.x',
    executionRole: { type: 'create' },
  });
  await rememberRoleOf(plainFunction);
  await api('POST', '/lambda/functions', {
    functionName: workerFunction,
    runtime: 'nodejs22.x',
    executionRole: { type: 'existing', roleArn: sqsRoleArn },
  });
  for (let index = 0; index < SENT_MESSAGES; index += 1) {
    await api('POST', `/sqs/queues/${queueName}/messages`, { body: `{"message":${index}}` });
  }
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
  const subscriptions = await api('GET', '/sns/subscriptions')
    .then((response) => response.json())
    .catch(() => ({ subscriptions: [] }));
  for (const subscription of subscriptions.subscriptions ?? []) {
    if (subscription.endpoint !== queueArn || !subscription.arn) continue;
    await api('DELETE', `/sns/subscriptions/${encodeURIComponent(subscription.arn)}`).catch(
      () => {},
    );
  }
  for (const functionName of [plainFunction, workerFunction]) {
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
  await api('DELETE', `/sns/topics/${encodeURIComponent(topicArn)}`).catch(() => {});
  for (const name of [queueName, failingQueueName, deadLetterQueueName]) {
    await api('DELETE', `/sqs/queues/${name}`).catch(() => {});
  }
}

async function run(iam) {
  await setUp(iam);

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await checkMonitoring(page);
    await subscribeToTopic(page);
    await configureLambdaTrigger(page);
    await redriveDeadLetterQueue(page);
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
  console.error(`[sqs smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
