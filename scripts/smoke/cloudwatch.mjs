// Browser smoke test for the CloudWatch screens: Logs, Logs Insights, metrics, alarms, dashboards and Overview. Needs the API (8787), the web dev server
// (5173) and the emulator running. Usage: node scripts/smoke/cloudwatch.mjs [screenshot directory]
// PLAYGROUND_WEB_URL points it at another web server.
import { readFileSync, mkdirSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  CloudWatchClient,
  DeleteAnomalyDetectorCommand,
  DescribeAnomalyDetectorsCommand,
  PutMetricDataCommand,
} from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient, PutLogEventsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';
import {
  cleanUpAlarmFeatures,
  useAlarmFeatures,
  useAnomalyDetection,
} from './lib/cloudwatch-alarms.mjs';
import { cleanUpClassicMetrics, useClassicMetrics } from './lib/cloudwatch-classic-metrics.mjs';
import {
  cleanUpDashboardWidgets,
  useDashboardWidgets,
} from './lib/cloudwatch-dashboard-widgets.mjs';
import { cleanUpIngestion, useIngestionAndSetup } from './lib/cloudwatch-ingestion.mjs';
import { cleanUpLogAnalyticsExtras, useLogAnalyticsExtras } from './lib/cloudwatch-insights.mjs';
import { cleanUpLogGroupSettings, useLogGroupSettings } from './lib/cloudwatch-log-settings.mjs';
import { cleanUpMetricPages, useMetricPages } from './lib/cloudwatch-metric-pages.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
const STEP_TIMEOUT_MS = 20_000;
const VIEWPORT = { width: 1440, height: 1000 };
const EVENT_SPACING_MS = 250;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
// The emulator evaluates alarms on each whole minute (since 1.0.1111)
const ALARM_STATE_TIMEOUT_MS = 90_000;
const ALARM_REFRESH_INTERVAL_MS = 2000;
const BREACHING_VALUE = 50;
const MS_PER_MINUTE = 60_000;
// The code editor reports changes after a short delay
const EDITOR_SETTLE_MS = 500;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cloudwatch');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const logGroupName = `/lc-logs/smoke-${suffix}`;
const logStreamName = `2026/11/14/[$LATEST]smoke${suffix.replace(/\W/g, '')}`;
const errorMessage = JSON.stringify({ level: 'ERROR', message: 'Smoke failure', code: 42 });
const metricNamespace = `Playground/lc-cw-smoke-${suffix}`;
const metricName = 'SmokeLoad';
const dimensionName = 'Host';
const alarmName = `lc-cw-smoke-alarm-${suffix}`;
const dashboardName = `lc-cw-smoke-${suffix}`;
const dashboardCopyName = `${dashboardName}-copy`;
const renamedDashboardName = `${dashboardName}-renamed`;
const textWidgetHeading = 'Smoke notes';
const topicName = `lc-cw-smoke-${suffix}`;
const savedQueryFolder = 'lc-cw-smoke';
const savedQueryName = `errors-${suffix}`;
const tailMessage = `TAIL smoke event ${suffix}`;
let topicArn = null;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
// The step that was running, so a console error says where it came from
let currentStep = 'start';

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(`${problem} (during: ${currentStep})`);
}

function log(message) {
  currentStep = message;
  console.log(`[cloudwatch smoke] ${message}`);
}

function groupPath(name) {
  return `/cloudwatch/log-groups/${encodeURIComponent(name)}`;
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

/** SDK settings for the emulator, from the session files it writes on every start. */
function emulatorClientConfig() {
  const sessionDirectory = path.join(
    process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
    EMULATOR_PORT,
  );
  const credentialsText = readFileSync(path.join(sessionDirectory, 'emulator_credentials'), 'utf8');
  const readValue = (key) => credentialsText.match(new RegExp(`${key}\\s*=\\s*(.+)`))?.[1].trim();
  return {
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: {
      accessKeyId: readValue('aws_access_key_id'),
      secretAccessKey: readValue('aws_secret_access_key'),
    },
    requestHandler: new NodeHttpHandler({
      httpsAgent: new https.Agent({ ca: readFileSync(path.join(sessionDirectory, 'ca.pem')) }),
    }),
    disableHostPrefix: true,
  };
}

/** The API has no PutLogEvents route, so the events come straight from the emulator SDK. */
function createLogsClient() {
  return new CloudWatchLogsClient(emulatorClientConfig());
}

/** Datapoints come from the SDK too, as an application would publish them. */
async function putSmokeMetricData() {
  const now = Date.now();
  await new CloudWatchClient(emulatorClientConfig()).send(
    new PutMetricDataCommand({
      Namespace: metricNamespace,
      MetricData: [3, 2, 1, 0].map((minutesAgo) => ({
        MetricName: metricName,
        Value: BREACHING_VALUE + minutesAgo,
        Timestamp: new Date(now - minutesAgo * MS_PER_MINUTE - 1000),
        Dimensions: [{ Name: dimensionName, Value: 'smoke' }],
      })),
    }),
  );
}

async function putSmokeEvents() {
  const messages = [
    'START RequestId: smoke-1 Version: $LATEST',
    JSON.stringify({ level: 'INFO', message: 'Smoke started' }),
    errorMessage,
    'END RequestId: smoke-1',
  ];
  const start = Date.now() - messages.length * EVENT_SPACING_MS;
  const logEvents = messages.map((message, index) => ({
    timestamp: start + index * EVENT_SPACING_MS,
    message,
  }));
  await createLogsClient().send(
    new PutLogEventsCommand({ logGroupName, logStreamName, logEvents }),
  );
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

// Cloudscape reports misuse (duplicate hrefs, bad props) as [AwsUi] warnings. The locale warning
// comes from the browser's locale reaching DateRangePicker and is fixed app-wide, not here.
const AWSUI_WARNING = /^\[AwsUi\]/;
const KNOWN_LOCALE_WARNING = /Invalid locale provided/;

function watchForProblems(page) {
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') recordProblem(`console error: ${text}`);
    if (AWSUI_WARNING.test(text) && !KNOWN_LOCALE_WARNING.test(text)) {
      recordProblem(`console ${message.type()}: ${text}`);
    }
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

/** Loads every Logs route once so dependency re-bundling happens before the measured run. */
async function warmUp(page) {
  const missingGroup = groupPath('/lc-logs/warm-up-missing');
  const warmUpPaths = [
    '/cloudwatch/overview',
    '/cloudwatch/metrics',
    '/cloudwatch/alarms',
    '/cloudwatch/alarms/create',
    '/cloudwatch/alarms/lc-cw-warm-up-missing',
    '/cloudwatch/dashboards',
    '/cloudwatch/dashboards/lc-cw-warm-up-missing',
    '/cloudwatch/log-groups',
    '/cloudwatch/log-groups/create',
    '/cloudwatch/logs-insights',
    missingGroup,
    `${missingGroup}/events`,
    `${missingGroup}/streams/missing`,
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

async function chooseSelectOption(page, selectLabel, optionLabel) {
  await page.getByRole('button', { name: selectLabel }).click();
  await page.getByRole('option', { name: optionLabel, exact: true }).click();
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function expectTitle(page, expectedStart) {
  const title = await page.title();
  if (!title.startsWith(expectedStart)) {
    throw new Error(`Unexpected document title: ${title}`);
  }
}

async function createLogGroup(page) {
  log('Log groups list');
  await openPage(
    page,
    `${BASE_URL}/cloudwatch/log-groups`,
    page.getByRole('heading', { level: 1, name: /Log groups/ }),
  );
  await screenshot(page, 'log-groups-list');

  log(`Create log group ${logGroupName}`);
  await page.getByRole('button', { name: 'Create log group' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create log group' }).waitFor();
  await page.getByPlaceholder('Enter log group name').fill(logGroupName);
  await chooseSelectOption(page, /^Retention setting/, '1 week');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('purpose');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'create-log-group-filled');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: logGroupName }).waitFor();
  await expectFlash(page, `Log group ${logGroupName} created successfully.`);
  await page.getByText('1 week').first().waitFor();
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByText(logGroupName)
    .first()
    .waitFor();
  await expectTitle(page, `${logGroupName} | Log Groups`);
  await screenshot(page, 'log-group-detail');
}

async function createLogStream(page) {
  log(`Create log stream ${logStreamName}`);
  await page.getByRole('button', { name: 'Create log stream' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Log stream name' }).fill(logStreamName);
  await screenshot(page, 'create-log-stream-dialog');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Log stream ${logStreamName} created successfully.`);
  await page.getByRole('link', { name: logStreamName }).waitFor();
}

async function viewStreamEvents(page) {
  log('Put events and open the stream');
  await putSmokeEvents();
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.getByRole('link', { name: logStreamName }).click();
  await page.getByText('4 events loaded').waitFor();
  await page.getByText('No older events at this moment.').waitFor();
  await expectTitle(page, `${logStreamName} | ${logGroupName} | Log Groups`);

  log('Expand the JSON event');
  const errorRow = page.getByRole('row').filter({ hasText: errorMessage });
  await errorRow.getByRole('button', { name: 'Expand this log event' }).click();
  await page.getByText('"code": 42').waitFor();
  await screenshot(page, 'log-events-expanded');

  log('Filter the stream');
  const filter = page.getByRole('searchbox', { name: 'Filter events' });
  await filter.fill('ERROR');
  await filter.press('Enter');
  await page.getByText('1 event loaded').waitFor();
  await screenshot(page, 'log-events-filtered');
}

async function searchLogGroup(page) {
  log('Search log group with a JSON pattern');
  await openPage(
    page,
    `${BASE_URL}${groupPath(logGroupName)}`,
    page.getByRole('heading', { level: 1, name: logGroupName }),
  );
  await page.getByRole('link', { name: 'Search log group' }).click();
  await page.getByText('4 events loaded').waitFor();
  const filter = page.getByRole('searchbox', { name: 'Filter events' });
  await filter.fill('{ $.level = "ERROR" }');
  await filter.press('Enter');
  await page.getByText('1 event loaded').waitFor();
  await page.getByRole('link', { name: logStreamName }).waitFor();
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByText('All events')
    .first()
    .waitFor();
  await screenshot(page, 'search-log-group');
}

async function typeIntoCodeEditor(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  // Typing key by key races ace's live autocompletion, which swallows some keys
  await page.keyboard.insertText(text);
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function runLogsInsightsQueries(page) {
  log('View in Logs Insights from the log group page');
  await openPage(
    page,
    `${BASE_URL}${groupPath(logGroupName)}`,
    page.getByRole('heading', { level: 1, name: logGroupName }),
  );
  await page.getByRole('link', { name: 'View in Logs Insights' }).click();
  await page.getByRole('heading', { level: 1, name: 'Log Analytics' }).waitFor();
  await expectTitle(page, 'Log Analytics');
  // The log group filter shows the group as a token
  await page.getByRole('main').getByText(logGroupName, { exact: true }).first().waitFor();
  await page.getByText('Welcome to Log Analytics').waitFor();
  await screenshot(page, 'logs-insights');

  log('Run the default query');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByText('Showing 4 of 4 records matched').waitFor({ timeout: STEP_TIMEOUT_MS });
  const results = page.getByRole('table', { name: 'Query results' });
  await results.getByText('END RequestId: smoke-1').waitFor();
  await screenshot(page, 'logs-insights-results');

  log('Filter with a second query, run it with Ctrl+Enter and expand the record');
  await typeIntoCodeEditor(
    page,
    'fields @timestamp, @message\n| filter @message like /Smoke failure/\n| sort @timestamp desc',
  );
  await page.keyboard.press('ControlOrMeta+Enter');
  await page.getByText('Showing 1 of 1 record matched').waitFor({ timeout: STEP_TIMEOUT_MS });
  await results.getByRole('button', { name: 'Expand this record' }).first().click();
  await page.getByLabel('Log event').getByText('"Smoke failure"').waitFor();
  await screenshot(page, 'logs-insights-expanded');

  log('Query history lists the query');
  await page.getByRole('button', { name: 'Query history' }).click();
  const dialog = page.getByRole('dialog', { name: 'Query history' });
  await dialog
    .getByText(/filter @message like \/Smoke failure\//)
    .first()
    .waitFor();
  await screenshot(page, 'logs-insights-history');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
}

async function useLogEventsTools(page) {
  log('Log events: Display as plain text, download the events, Start tailing link');
  await openPage(
    page,
    `${BASE_URL}${groupPath(logGroupName)}/streams/${encodeURIComponent(logStreamName)}`,
    page.getByText('4 events loaded'),
  );
  await page.getByRole('button', { name: 'Display' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'View in plain text' }).click();
  await page
    .getByLabel('Log events')
    .getByText(/END RequestId: smoke-1/)
    .waitFor();
  await screenshot(page, 'log-events-plain-text');
  await page.getByRole('button', { name: 'Actions' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Download search results (CSV)' }).click();
  const file = await download;
  if (!file.suggestedFilename().endsWith('.csv')) {
    recordProblem(`unexpected download name ${file.suggestedFilename()}`);
  }
  const filter = page.getByRole('searchbox', { name: 'Filter events' });
  await filter.fill('ERROR');
  await filter.press('Enter');
  await page.getByText('1 event loaded').waitFor();
  await page.getByRole('link', { name: 'Create metric filter' }).waitFor();
  await page.getByRole('link', { name: 'Start tailing' }).waitFor();
}

async function runLogAnalyticsTools(page) {
  log('Log Analytics: Add stats to visualize, Analyze patterns, save and delete a query');
  await openPage(
    page,
    `${BASE_URL}/cloudwatch/logs-insights?logGroup=${encodeURIComponent(logGroupName)}`,
    page.getByText('Welcome to Log Analytics'),
  );
  await page.getByRole('button', { name: 'Add stats to visualize' }).click();
  await page.getByRole('tab', { name: 'Visualization', selected: true }).waitFor();
  await screenshot(page, 'logs-insights-visualization');
  // Patterns need the events themselves, not the counts of the stats query
  await typeIntoCodeEditor(page, 'fields @timestamp, @message');
  await page.getByRole('button', { name: 'Analyze patterns' }).click();
  await page.getByRole('tab', { name: 'Logs', selected: true }).waitFor();
  await page.getByRole('columnheader', { name: '@pattern' }).waitFor();
  await screenshot(page, 'logs-insights-patterns');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const saveDialog = page.getByRole('dialog', { name: 'Save query' });
  await saveDialog.getByLabel('Query name').fill(savedQueryName);
  await saveDialog.getByLabel(/Folder/).fill(savedQueryFolder);
  await saveDialog.getByRole('button', { name: 'Save query' }).click();
  await expectFlash(page, `Query ${savedQueryFolder}/${savedQueryName} was saved.`);

  await page.getByRole('button', { name: 'Saved queries' }).click();
  const listDialog = page.getByRole('dialog', { name: 'Saved queries' });
  await listDialog.getByRole('radio', { name: `${savedQueryFolder}/${savedQueryName}` }).check();
  await screenshot(page, 'logs-insights-saved-queries');
  await listDialog.getByRole('button', { name: 'Delete' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete saved query' });
  await deleteDialog.getByRole('textbox').fill('delete');
  await deleteDialog.getByRole('button', { name: 'Delete' }).click();
  await expectFlash(page, `Saved query ${savedQueryFolder}/${savedQueryName} was deleted.`);
  await page
    .getByRole('dialog', { name: 'Saved queries' })
    .getByRole('button', { name: 'Cancel' })
    .click();
}

async function tailLogGroup(page) {
  log('Start tailing from the log group page and see a new event arrive');
  await openPage(
    page,
    `${BASE_URL}${groupPath(logGroupName)}`,
    page.getByRole('heading', { level: 1, name: logGroupName }),
  );
  await page.getByRole('link', { name: 'Start tailing' }).click();
  await page.getByRole('heading', { level: 1, name: 'Live tail' }).waitFor();
  await page.getByText(/^Tailing since/).waitFor();
  await page.getByRole('textbox', { name: /Highlight terms/ }).fill('smoke');
  await createLogsClient().send(
    new PutLogEventsCommand({
      logGroupName,
      logStreamName,
      logEvents: [{ timestamp: Date.now(), message: tailMessage }],
    }),
  );
  const table = page.getByRole('table', { name: 'Live tail events' });
  await table.getByText(tailMessage).first().waitFor({ timeout: STEP_TIMEOUT_MS });
  await table.locator('mark').first().waitFor();
  await screenshot(page, 'live-tail');
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByText('Stopped', { exact: true }).waitFor();
}

async function editRetentionAndTags(page) {
  log('Edit retention from the log group page');
  await openPage(
    page,
    `${BASE_URL}${groupPath(logGroupName)}`,
    page.getByRole('heading', { level: 1, name: logGroupName }),
  );
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit retention setting' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Expire events after:').waitFor();
  await dialog.getByRole('button', { name: /1 week/ }).click();
  await page.getByRole('option', { name: '2 weeks', exact: true }).click();
  await screenshot(page, 'edit-retention-dialog');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Retention setting for log group ${logGroupName} updated successfully.`);
  await page.getByText('2 weeks').first().waitFor();

  log('Tags tab');
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByRole('tabpanel').getByText('purpose').waitFor();
  await screenshot(page, 'log-group-tags');
  await page.getByRole('tab', { name: 'Log streams' }).click();
}

async function deleteLogStream(page) {
  log('Delete the log stream');
  const row = page.getByRole('row').filter({ hasText: logStreamName });
  await row.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Are you sure you want to delete the following log stream(s)?').waitFor();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Log stream ${logStreamName} deleted successfully.`);
  await page.getByRole('link', { name: logStreamName }).waitFor({ state: 'detached' });
}

async function deleteLogGroup(page) {
  log('Delete the log group from the list');
  const checkbox = page.getByRole('checkbox', { name: `${logGroupName} is not selected` });
  await openPage(page, `${BASE_URL}/cloudwatch/log-groups`, checkbox);
  await checkbox.check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete log group(s)' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Are you sure you want to delete the following log group(s)?').waitFor();
  await screenshot(page, 'delete-log-group-dialog');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Log group ${logGroupName} deleted successfully.`);
  await page.getByRole('link', { name: logGroupName }).waitFor({ state: 'detached' });
}

/** Drills into the smoke namespace of a metrics browser (page or dialog) and selects the metric. */
async function selectSmokeMetric(scope, selectionRole) {
  await scope
    .getByRole('searchbox', { name: 'Filter by any metric, dimension, resource id or account id' })
    .fill(suffix);
  await scope.getByRole('link', { name: metricNamespace, exact: true }).click();
  await scope.getByRole('link', { name: dimensionName, exact: true }).click();
  const row = scope.getByRole('row').filter({ hasText: metricName });
  await row.getByRole(selectionRole).check();
}

async function expectGraphWithData(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.getByText('Loading chart').first().waitFor({ state: 'detached' });
  if ((await page.getByText('No data available.').count()) > 0) {
    throw new Error('The metric graph shows "No data available."');
  }
}

async function graphMetric(page) {
  log('Browse and graph a custom metric');
  await putSmokeMetricData();
  await openPage(
    page,
    `${BASE_URL}/cloudwatch/metrics`,
    page.getByRole('heading', { level: 1, name: 'Metrics' }),
  );
  await expectTitle(page, 'Metrics | CloudWatch');
  await selectSmokeMetric(page, 'checkbox');
  await page.getByRole('heading', { name: metricName }).waitFor();
  await page.getByRole('tab', { name: 'Graphed metrics (1)' }).waitFor();
  await expectGraphWithData(page);
  await screenshot(page, 'metrics-graph');
}

async function createAlarmWithWizard(page) {
  log(`Create alarm ${alarmName} through the wizard`);
  const createdTopic = await api('POST', '/sns/topics', { name: topicName });
  topicArn = (await createdTopic.json()).arn;
  await openPage(
    page,
    `${BASE_URL}/cloudwatch/alarms/create`,
    page.getByRole('button', { name: 'Select metric', exact: true }),
  );
  await expectTitle(page, 'Create alarm | Alarms | CloudWatch');
  await page.getByRole('button', { name: 'Select metric', exact: true }).click();
  const metricDialog = page.getByRole('dialog', { name: 'Select metric' });
  await selectSmokeMetric(metricDialog, 'radio');
  await screenshot(page, 'select-metric-dialog');
  await metricDialog.getByRole('button', { name: 'Select metric', exact: true }).click();
  await page.getByRole('button', { name: 'Edit metric' }).waitFor();
  await page.getByRole('textbox', { name: 'Threshold value' }).fill('10');
  await expectGraphWithData(page);
  await screenshot(page, 'create-alarm-step-1');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  log('Notify the SNS topic in ALARM');
  await page.getByRole('button', { name: 'Add notification' }).click();
  await page.getByRole('button', { name: /SNS topic 1/ }).click();
  await page.getByRole('option', { name: new RegExp(topicName) }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('textbox', { name: 'Alarm name' }).fill(alarmName);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText(`Send a notification to ${topicName}`).waitFor();
  await screenshot(page, 'create-alarm-preview');
  await page.getByRole('button', { name: 'Create alarm', exact: true }).click();
  await expectFlash(page, `Successfully created alarm ${alarmName}.`);
  await page.getByRole('heading', { level: 1, name: /Alarms/ }).waitFor();
}

async function waitForAlarmState(page) {
  log('Wait for the alarm to reach ALARM');
  const row = page.getByRole('row').filter({ hasText: alarmName });
  const deadline = Date.now() + ALARM_STATE_TIMEOUT_MS;
  while (!(await row.getByText('In alarm').isVisible())) {
    if (Date.now() > deadline) throw new Error(`Alarm ${alarmName} did not reach ALARM`);
    await page.waitForTimeout(ALARM_REFRESH_INTERVAL_MS);
    await page.getByRole('button', { name: 'Refresh' }).click();
  }
  await row.getByText(`${metricName} > 10 for 1 datapoints within 5 minutes`).waitFor();
  await row.getByText('Actions enabled').waitFor();
  await screenshot(page, 'alarms-list');

  log('Alarm page with its history');
  await row.getByRole('link', { name: alarmName }).click();
  await page.getByRole('heading', { level: 1, name: alarmName }).waitFor();
  await expectTitle(page, `${alarmName} | Alarms`);
  await page.getByRole('tab', { name: 'History' }).click();
  await page.getByText('Alarm updated from INSUFFICIENT_DATA to ALARM').waitFor();
  await page.getByText(`Successfully executed action ${topicArn}`).waitFor();
  await screenshot(page, 'alarm-detail-history');
}

async function overviewWithAlarm(page) {
  log('Overview with an alarm');
  await openPage(
    page,
    `${BASE_URL}/cloudwatch`,
    page.getByRole('heading', { level: 1, name: 'Overview' }),
  );
  await page.getByRole('heading', { name: /Alarm summary/ }).waitFor();
  await page.getByRole('link', { name: alarmName }).waitFor();
  await screenshot(page, 'overview');
}

async function createDashboardWithWidget(page) {
  log(`Create dashboard ${dashboardName}`);
  await openPage(
    page,
    `${BASE_URL}/cloudwatch/dashboards`,
    page.getByRole('heading', { level: 1, name: /Custom Dashboards/ }),
  );
  await page.getByRole('button', { name: 'Create dashboard' }).first().click();
  const createDialog = page.getByRole('dialog', { name: 'Create new dashboard' });
  await createDialog.getByRole('textbox', { name: 'Dashboard name' }).fill(dashboardName);
  await screenshot(page, 'create-dashboard-dialog');
  await createDialog.getByRole('button', { name: 'Create dashboard' }).click();
  await page.getByRole('heading', { level: 1, name: dashboardName }).waitFor();
  await expectFlash(page, `Successfully created dashboard ${dashboardName}.`);

  log('Add a line widget and a text widget, then save');
  await chooseWidgetType(page, 'Line');
  const lineDialog = page.getByRole('dialog', { name: 'Add line widget' });
  await selectSmokeMetric(lineDialog, 'checkbox');
  await screenshot(page, 'dashboard-metric-widget-editor');
  await lineDialog.getByRole('button', { name: 'Create widget' }).click();
  await chooseWidgetType(page, 'Text');
  const textDialog = page.getByRole('dialog', { name: 'Add text widget' });
  await textDialog.getByRole('textbox', { name: 'Markdown' }).fill(`# ${textWidgetHeading}`);
  await textDialog.getByRole('button', { name: 'Create widget' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Dashboard ${dashboardName} saved.`);
  await page.getByRole('heading', { name: metricName }).waitFor();
  await page.getByRole('heading', { name: textWidgetHeading }).waitFor();
  await expectGraphWithData(page);
  await screenshot(page, 'dashboard-with-widget');

  log('Move a widget with the keyboard and discard the change');
  await page.getByRole('button', { name: `Move ${metricName}` }).press('ArrowRight');
  await page.getByText('The dashboard has unsaved changes.').waitFor();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await page.getByText('The dashboard has unsaved changes.').waitFor({ state: 'detached' });

  log('Mark the dashboard as a favorite');
  await page.getByRole('button', { name: `Add ${dashboardName} to favorites` }).click();
  await page.getByRole('button', { name: `Remove ${dashboardName} from favorites` }).waitFor();
}

async function chooseWidgetType(page, typeLabel) {
  await page.getByRole('button', { name: 'Add widget' }).first().click();
  const typeDialog = page.getByRole('dialog', { name: 'Add widget' });
  await typeDialog.getByRole('radio', { name: typeLabel, exact: true }).check();
  await typeDialog.getByRole('button', { name: 'Next' }).click();
}

async function chooseDashboardAction(page, actionText) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: actionText }).click();
}

async function saveAsRenameAndDeleteDashboard(page) {
  log(`Save ${dashboardName} as ${dashboardCopyName}`);
  await chooseDashboardAction(page, 'Save dashboard as');
  const saveAsDialog = page.getByRole('dialog', { name: 'Save dashboard as' });
  await saveAsDialog.getByRole('textbox', { name: 'Dashboard name' }).fill(dashboardCopyName);
  await saveAsDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Successfully saved dashboard ${dashboardCopyName}.`);
  await page.getByRole('heading', { level: 1, name: dashboardCopyName }).waitFor();
  await page.getByRole('heading', { name: textWidgetHeading }).waitFor();

  log(`Rename it to ${renamedDashboardName}`);
  await chooseDashboardAction(page, 'Rename dashboard');
  const renameDialog = page.getByRole('dialog', { name: 'Rename dashboard' });
  await renameDialog.getByRole('textbox', { name: 'Dashboard name' }).fill(renamedDashboardName);
  await renameDialog.getByRole('button', { name: 'Rename', exact: true }).click();
  await expectFlash(
    page,
    `Successfully renamed dashboard ${dashboardCopyName} to ${renamedDashboardName}.`,
  );
  await page.getByRole('heading', { level: 1, name: renamedDashboardName }).waitFor();

  log('Delete it from its page');
  await chooseDashboardAction(page, 'Delete dashboard');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted dashboard ${renamedDashboardName}.`);
  await page.getByRole('heading', { level: 1, name: /Custom Dashboards/ }).waitFor();
  await page.getByRole('button', { name: `Remove ${dashboardName} from favorites` }).waitFor();
}

async function openAutomaticDashboard(page) {
  log(`Open the automatic dashboard of ${metricNamespace}`);
  const filter = page.getByRole('searchbox', { name: 'Find automatic dashboards' });
  await openPage(page, `${BASE_URL}/cloudwatch/dashboards?tab=automatic`, filter);
  await filter.fill(suffix);
  await page.getByRole('link', { name: metricNamespace, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: metricNamespace }).waitFor();
  await expectTitle(page, `${metricNamespace} | Dashboards | CloudWatch`);
  await page.getByRole('heading', { name: `${metricName}: Average` }).waitFor();
  await expectGraphWithData(page);
  await screenshot(page, 'automatic-dashboard');
}

async function deleteDashboardAndAlarm(page) {
  log('Delete the dashboard from the list');
  const checkbox = page.getByRole('checkbox', { name: `Select dashboard ${dashboardName}` });
  await openPage(page, `${BASE_URL}/cloudwatch/dashboards`, checkbox);
  await checkbox.check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted dashboard ${dashboardName}.`);
  await page.getByRole('link', { name: dashboardName }).waitFor({ state: 'detached' });

  log('Delete the alarm from its page');
  await openPage(
    page,
    `${BASE_URL}/cloudwatch/alarms/${encodeURIComponent(alarmName)}`,
    page.getByRole('heading', { level: 1, name: alarmName }),
  );
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted alarm ${alarmName}.`);
  await page.getByRole('heading', { level: 1, name: /Alarms/ }).waitFor();
}

/**
 * The anomaly detection alarm step leaves the detector of the smoke metric, which Playground has
 * no page for; deleting an alarm keeps its detector, as in CloudWatch.
 */
async function deleteSmokeAnomalyDetectors() {
  const client = new CloudWatchClient(emulatorClientConfig());
  const { AnomalyDetectors = [] } = await client.send(
    new DescribeAnomalyDetectorsCommand({ Namespace: metricNamespace }),
  );
  for (const detector of AnomalyDetectors) {
    if (!detector.SingleMetricAnomalyDetector) continue;
    await client.send(
      new DeleteAnomalyDetectorCommand({
        SingleMetricAnomalyDetector: detector.SingleMetricAnomalyDetector,
      }),
    );
  }
}

async function cleanUp() {
  const response = await api('GET', '/cloudwatch/logs/query-definitions').catch(() => null);
  const savedQueries = response ? await response.json().catch(() => null) : null;
  for (const query of savedQueries?.queryDefinitions ?? []) {
    if (query.name === `${savedQueryFolder}/${savedQueryName}`) {
      await api('DELETE', `/cloudwatch/logs/query-definitions/${query.id}`).catch(() => {});
    }
  }
  await cleanUpLogGroupSettings(api, suffix);
  await cleanUpLogAnalyticsExtras(api, suffix);
  await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`).catch(() => {});
  await cleanUpAlarmFeatures(api, suffix);
  await cleanUpMetricPages(api, suffix);
  await cleanUpClassicMetrics(api, suffix);
  await cleanUpDashboardWidgets(api, suffix);
  await cleanUpIngestion(api, suffix);
  await api('DELETE', `/cloudwatch/alarms/${encodeURIComponent(alarmName)}`).catch(() => {});
  await deleteSmokeAnomalyDetectors().catch((error) => {
    problems.push(
      `anomaly detector clean-up failed: ${error instanceof Error ? error.message : error}`,
    );
  });
  for (const name of [dashboardName, dashboardCopyName, renamedDashboardName]) {
    await api('DELETE', `/cloudwatch/dashboards/${encodeURIComponent(name)}`).catch(() => {});
  }
  if (topicArn) {
    await api('DELETE', `/sns/topics/${encodeURIComponent(topicArn)}`).catch(() => {});
  }
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await createLogGroup(page);
    await createLogStream(page);
    await viewStreamEvents(page);
    await searchLogGroup(page);
    await runLogsInsightsQueries(page);
    await useLogEventsTools(page);
    await runLogAnalyticsTools(page);
    await useLogAnalyticsExtras({
      page,
      baseUrl: BASE_URL,
      logGroupName,
      suffix,
      openPage,
      expectFlash,
      screenshot,
      log,
      recordProblem,
    });
    await tailLogGroup(page);
    await editRetentionAndTags(page);
    await useLogGroupSettings({
      page,
      baseUrl: BASE_URL,
      logGroupName,
      suffix,
      errorMessage,
      groupPath,
      openPage,
      expectFlash,
      screenshot,
      chooseSelectOption,
      log,
    });
    await deleteLogStream(page);
    await deleteLogGroup(page);
    await graphMetric(page);
    await useClassicMetrics({
      page,
      suffix,
      metricNamespace,
      metricName,
      api,
      chooseSelectOption,
      screenshot,
      log,
    });
    await useMetricPages({
      page,
      baseUrl: BASE_URL,
      suffix,
      metricNamespace,
      metricName,
      dimensionName,
      openPage,
      expectFlash,
      screenshot,
      chooseSelectOption,
      log,
    });
    await useIngestionAndSetup({
      page,
      baseUrl: BASE_URL,
      suffix,
      api,
      openPage,
      expectFlash,
      screenshot,
      log,
    });
    await createAlarmWithWizard(page);
    await waitForAlarmState(page);
    await overviewWithAlarm(page);
    await useAlarmFeatures({
      page,
      baseUrl: BASE_URL,
      alarmName,
      suffix,
      openPage,
      expectFlash,
      screenshot,
      log,
    });
    await createDashboardWithWidget(page);
    await useDashboardWidgets({
      page,
      baseUrl: BASE_URL,
      suffix,
      dashboardName,
      textWidgetHeading,
      api,
      openPage,
      expectFlash,
      screenshot,
      log,
    });
    await saveAsRenameAndDeleteDashboard(page);
    await openAutomaticDashboard(page);
    await useAnomalyDetection({
      page,
      baseUrl: BASE_URL,
      alarmName,
      suffix,
      openPage,
      expectFlash,
      screenshot,
      log,
    });
    await deleteDashboardAndAlarm(page);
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
  console.error(`[cloudwatch smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
