// Browser smoke test for the API Gateway screens. Needs the API (8787), the web dev server
// (5173) and the emulator running. Usage: node scripts/smoke/apigateway.mjs [screenshot dir]
//
// It creates its own Node.js Lambda function with the SDK, builds an HTTP API through the
// wizard and a REST API through its pages, moves between their pages with the per-API side
// navigation, configures CORS, reimports a definition and edits stage throttling and metrics,
// tags both APIs, calls both deployed APIs for real through the emulator, then deletes
// everything it created.
import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { CreateRoleCommand, DeleteRoleCommand, IAMClient } from '@aws-sdk/client-iam';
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
const FUNCTION_ACTIVE_ATTEMPTS = 20;
const FUNCTION_POLL_MS = 500;
const VIEWPORT = { width: 1440, height: 1000 };
const HTTP_OK = 200;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 500;
const CORS_ORIGIN = 'https://app.example.com';
// High limits on purpose: the emulator has an open bug that answers 429 at very low limits
const THROTTLING_BURST_LIMIT = '5000';
const THROTTLING_RATE_LIMIT = '10000';
const SMOKE_TAG_KEY = 'lc-smoke';
const SMOKE_TAG_VALUE = 'apigateway';

const sessionDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  new URL(EMULATOR_ENDPOINT).port,
);

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'apigateway');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const functionName = `lc-apigw-smoke-fn-${suffix}`;
const httpApiName = `lc-apigw-smoke-http-${suffix}`;
const restApiName = `lc-apigw-smoke-rest-${suffix}`;
const HANDLER_SOURCE = `export const handler = async (event) => ({
  statusCode: 200,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ hello: 'from lambda', path: event.rawPath ?? event.path }),
});`;

const CLOUDSCAPE_WARNING_PREFIX = '[AwsUi]';
const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[apigateway smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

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
const httpsAgent = new https.Agent({ ca: session.ca });
const clientConfig = {
  endpoint: EMULATOR_ENDPOINT,
  region: REGION,
  credentials: { accessKeyId: session.accessKeyId, secretAccessKey: session.secretAccessKey },
  requestHandler: new NodeHttpHandler({ httpsAgent }),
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

async function api(method, apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`, { method });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response;
}

/** Calls a deployed API the way a client on the host would: HTTPS with the emulator CA. */
function callDeployedApi(url, headers = {}) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { agent: httpsAgent, headers }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode, body, headers: response.headers }),
        );
      })
      .on('error', reject);
  });
}

async function expectCorsHeader(url) {
  const { status, headers } = await callDeployedApi(url, { Origin: CORS_ORIGIN });
  if (status !== HTTP_OK || headers['access-control-allow-origin'] !== CORS_ORIGIN) {
    throw new Error(`GET ${url} with Origin answered ${status} without the CORS header`);
  }
  log(`GET ${url} with Origin -> access-control-allow-origin: ${CORS_ORIGIN}`);
}

async function expectLambdaAnswer(url) {
  const { status, body } = await callDeployedApi(url);
  if (status !== HTTP_OK || JSON.parse(body).hello !== 'from lambda') {
    throw new Error(`GET ${url} answered ${status}: ${body}`);
  }
  log(`GET ${url} -> ${status} ${body}`);
}

async function createFunction() {
  log(`Creating Lambda function ${functionName} with the SDK`);
  const { Role } = await iam.send(
    new CreateRoleCommand({
      RoleName: functionName,
      AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY,
    }),
  );
  await lambda.send(
    new CreateFunctionCommand({
      FunctionName: functionName,
      Runtime: 'nodejs22.x',
      Role: Role?.Arn,
      Handler: 'index.handler',
      Code: { ZipFile: zipSync({ 'index.mjs': strToU8(HANDLER_SOURCE) }) },
    }),
  );
  for (let attempt = 0; attempt < FUNCTION_ACTIVE_ATTEMPTS; attempt += 1) {
    const configuration = await lambda.send(
      new GetFunctionConfigurationCommand({ FunctionName: functionName }),
    );
    if (configuration.State === 'Active') return;
    await new Promise((resolve) => setTimeout(resolve, FUNCTION_POLL_MS));
  }
  throw new Error(`Function ${functionName} did not become Active`);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

function watchForProblems(page) {
  page.on('console', (message) => {
    if (message.type() === 'error') recordProblem(`console error: ${message.text()}`);
    // Cloudscape reports misused components as warnings with this prefix
    if (message.type() === 'warning' && message.text().includes(CLOUDSCAPE_WARNING_PREFIX)) {
      recordProblem(`console warning: ${message.text()}`);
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

/** Loads every API Gateway route once so dependency re-bundling happens before the run. */
async function warmUp(page) {
  const warmUpPaths = [
    '/apigateway/apis',
    '/apigateway/apis/create',
    '/apigateway/apis/create/http',
    '/apigateway/apis/create/rest',
    '/apigateway/apis/http/missing000/routes',
    '/apigateway/apis/http/missing000/routes/create',
    '/apigateway/apis/http/missing000/integrations/create',
    '/apigateway/apis/http/missing000/stages/create',
    '/apigateway/apis/http/missing000/stages',
    '/apigateway/apis/http/missing000/cors',
    '/apigateway/apis/http/missing000/cors/configure',
    '/apigateway/apis/http/missing000/reimport',
    '/apigateway/apis/http/missing000/throttling',
    '/apigateway/apis/http/missing000/metrics',
    '/apigateway/apis/rest/missing000/resources',
    '/apigateway/apis/rest/missing000/resources/root/create-method',
    '/apigateway/apis/rest/missing000/resources/root/methods/GET',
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

/**
 * Form pages close the side navigation, and it can still be closed on a later page. A closed
 * navigation stays in the DOM, so the toolbar toggle's aria-expanded tells whether it is open.
 */
async function showSideNavigation(page) {
  const toggle = page.getByRole('button', { name: 'Open service navigation' });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  return page.getByRole('navigation', { name: 'Service navigation' });
}

async function clickSideNavigationLink(page, name) {
  const navigation = await showSideNavigation(page);
  await navigation.getByRole('link', { name, exact: true }).click();
}

/** The page header's primary button; the side navigation has a "Deploy" section too. */
function headerDeployButton(page) {
  return page.getByRole('main').getByRole('button', { name: 'Deploy', exact: true }).first();
}

async function typeIntoCodeEditor(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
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

async function chooseSelectOption(page, selectName, optionName) {
  await page.getByRole('button', { name: selectName }).first().click();
  await page.getByRole('option', { name: optionName, exact: true }).click();
}

/** Types into the Lambda function picker and closes its suggestion list. */
async function enterFunction(page) {
  await page
    .getByRole('combobox', { name: /Lambda function/ })
    .first()
    .fill(functionName);
  await page.keyboard.press('Escape');
}

async function createHttpApi(page) {
  log('APIs list and Choose an API type');
  await openPage(page, `${BASE_URL}/apigateway/apis`, page.getByPlaceholder('Find APIs'));
  await screenshot(page, 'apis-list');
  await page.getByRole('button', { name: 'Create API' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Choose an API type' }).waitFor();
  await screenshot(page, 'choose-api-type');

  log(`HTTP API wizard for ${httpApiName}`);
  await page.getByRole('button', { name: 'Build HTTP API' }).click();
  await page.getByRole('heading', { name: 'API details' }).waitFor();
  await page.getByRole('textbox', { name: 'API name' }).fill(httpApiName);
  await page.getByRole('button', { name: 'Add integration' }).click();
  await enterFunction(page);
  await screenshot(page, 'http-step-1');
  await page.getByRole('button', { name: 'Next' }).click();

  const pathInput = page.getByRole('textbox', { name: 'Resource path 1' });
  await pathInput.waitFor();
  if ((await pathInput.inputValue()) !== `/${functionName}`) {
    throw new Error(`Unexpected proposed route path: ${await pathInput.inputValue()}`);
  }
  await chooseSelectOption(page, 'Method 1', 'GET');
  await pathInput.fill('/hello');
  await screenshot(page, 'http-step-2');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox', { name: '$default 0 Name' }).waitFor();
  await screenshot(page, 'http-step-3');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByText(`GET /hello → ${functionName} (Lambda)`).waitFor();
  await screenshot(page, 'http-step-4');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Successfully created API ${httpApiName} (`);
  await page.getByRole('heading', { level: 1, name: httpApiName }).waitFor();
  await page.getByRole('table').getByText('$default').waitFor();
  await screenshot(page, 'http-api-details');
}

async function checkHttpApi(page) {
  log('HTTP API routes, integrations and stages through the per-API side navigation');
  await clickSideNavigationLink(page, 'Routes');
  await page.getByRole('link', { name: `${functionName} (Lambda)` }).waitFor();
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: new RegExp(`^${httpApiName} \\(`) })
    .waitFor();
  await screenshot(page, 'http-routes');
  await clickSideNavigationLink(page, 'Integrations');
  await page.getByRole('table', { name: 'Integrations' }).getByText('GET /hello').waitFor();
  await screenshot(page, 'http-integrations');
  await clickSideNavigationLink(page, 'Stages');
  await page.getByRole('heading', { level: 1, name: 'Stages' }).waitFor();
  await screenshot(page, 'http-stages');

  log('Choose the $default stage with the header stage control');
  await page.getByRole('button', { name: 'Select a stage' }).click();
  await page.getByRole('menuitem', { name: '$default' }).click();
  await page.getByRole('heading', { name: 'Stage details' }).waitFor();
  const invokeUrl = (
    await page
      .getByText(/_aws\/execute-api/)
      .first()
      .innerText()
  ).trim();
  await screenshot(page, 'http-stage-details');
  await expectLambdaAnswer(`${invokeUrl}/hello`);

  log('Create stage dev without auto-deploy, then deploy it from the header');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Create stage' }).waitFor();
  await page.getByRole('textbox', { name: 'Name' }).fill('dev');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, 'Successfully created stage dev.');
  // The radio follows the URL, so it is checked once the router has re-rendered
  await page.getByRole('radio', { name: 'dev', exact: true }).click();
  await page.getByRole('button', { name: 'Stage: dev' }).waitFor();
  await headerDeployButton(page).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Choose the stage to deploy').waitFor();
  await screenshot(page, 'http-deploy-dialog');
  await dialog.getByRole('button', { name: 'Deploy', exact: true }).click();
  await expectFlash(page, 'Successfully deployed to stage dev');
  await screenshot(page, 'http-stage-deployed');
  const devUrl = (
    await page
      .getByText(/_aws\/execute-api\/.+\/dev$/)
      .first()
      .innerText()
  ).trim();
  await expectLambdaAnswer(`${devUrl}/hello`);
  return invokeUrl;
}

async function configureCors(page, invokeUrl) {
  log('Configure CORS, call the API with an Origin header, then clear CORS');
  await clickSideNavigationLink(page, 'CORS');
  await page.getByRole('heading', { level: 1, name: 'Cross-Origin Resource Sharing' }).waitFor();
  await page.getByText('No Origins are allowed').waitFor();
  await screenshot(page, 'http-cors-empty');
  await page.getByRole('button', { name: 'Configure', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Configure CORS' }).waitFor();
  await page.getByRole('textbox', { name: 'Access-Control-Allow-Origin' }).fill(CORS_ORIGIN);
  await page.getByRole('textbox', { name: 'Access-Control-Allow-Headers' }).fill('content-type');
  await screenshot(page, 'http-cors-configure');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Successfully configured CORS for ${httpApiName}.`);
  await page.getByText(CORS_ORIGIN, { exact: true }).waitFor();
  await screenshot(page, 'http-cors-configured');
  await expectCorsHeader(`${invokeUrl}/hello`);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click();
  await expectFlash(page, `Successfully cleared the CORS configuration of ${httpApiName}.`);
  await page.getByText('No Origins are allowed').waitFor();
}

async function reimportDefinition(page, invokeUrl) {
  log('Reimport a JSON definition that keeps GET /hello and adds a route without integration');
  const definition = JSON.stringify(
    {
      openapi: '3.0.1',
      // Reimport takes the API name from the title, so it keeps the name the clean-up looks for
      info: { title: httpApiName, version: '1.0' },
      paths: {
        '/hello': {
          get: {
            'x-amazon-apigateway-integration': {
              type: 'aws_proxy',
              uri: `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:${functionName}`,
              payloadFormatVersion: '2.0',
            },
          },
        },
        '/imported': { post: { responses: { 200: { description: 'OK' } } } },
      },
    },
    null,
    2,
  );
  await clickSideNavigationLink(page, 'Reimport');
  await page.getByRole('heading', { level: 1, name: 'Reimport API' }).waitFor();
  await typeIntoCodeEditor(page, definition);
  await screenshot(page, 'http-reimport');
  await page.getByRole('button', { name: 'Replace API', exact: true }).click();
  await expectFlash(page, `Successfully reimported API ${httpApiName}`);
  await expectFlash(page, 'POST /imported');
  await page.getByRole('heading', { level: 1, name: 'Routes' }).waitFor();
  await page.getByRole('table').getByText('POST /imported', { exact: true }).waitFor();
  await screenshot(page, 'http-reimported-routes');
  await expectLambdaAnswer(`${invokeUrl}/hello`);
}

async function apiIdByName(name) {
  const { apis } = await (await api('GET', '/apigateway/apis')).json();
  return apis.find((item) => item.name === name)?.id ?? '';
}

async function httpApiId() {
  return apiIdByName(httpApiName);
}

/** Adds the smoke tag in the Tags container on the page, then reads it back through the API. */
async function addSmokeTag(page, apiName, tagsPath) {
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').last().fill(SMOKE_TAG_KEY);
  await dialog.getByPlaceholder('Enter value').last().fill(SMOKE_TAG_VALUE);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Successfully updated the tags of ${apiName}.`);
  await page.getByRole('rowheader', { name: SMOKE_TAG_KEY }).waitFor();
  const { tags } = await (await api('GET', tagsPath)).json();
  if (tags[SMOKE_TAG_KEY] !== SMOKE_TAG_VALUE) {
    throw new Error(`Unexpected tags on ${apiName}: ${JSON.stringify(tags)}`);
  }
}

async function tagHttpApi(page) {
  log('Tag the HTTP API from its details page');
  await page.getByText('This API has no tags.').waitFor();
  await addSmokeTag(page, httpApiName, `/apigateway/http-apis/${await httpApiId()}/tags`);
  await screenshot(page, 'http-api-tags');
}

async function editStageSettings(page, invokeUrl) {
  log('Edit the default route throttling of $default (high limits)');
  await clickSideNavigationLink(page, 'Throttling');
  await page.getByRole('heading', { level: 1, name: 'Throttling for $default stage' }).waitFor();
  await page.getByRole('heading', { name: 'Account throttling' }).waitFor();
  await screenshot(page, 'http-throttling');
  await page.getByRole('button', { name: 'Edit default route throttling' }).click();
  const throttlingDialog = page.getByRole('dialog');
  await throttlingDialog.getByText('Enable throttling').click();
  await throttlingDialog
    .getByRole('spinbutton', { name: 'Burst limit' })
    .fill(THROTTLING_BURST_LIMIT);
  await throttlingDialog
    .getByRole('spinbutton', { name: 'Rate limit' })
    .fill(THROTTLING_RATE_LIMIT);
  await throttlingDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Successfully updated the default route throttling of stage $default.');
  await screenshot(page, 'http-throttling-saved');
  await expectLambdaAnswer(`${invokeUrl}/hello`);

  log('Turn on detailed route metrics by default');
  await clickSideNavigationLink(page, 'Metrics');
  await page.getByRole('heading', { level: 1, name: 'Metrics for $default stage' }).waitFor();
  await screenshot(page, 'http-metrics');
  await page.getByRole('button', { name: 'Edit default route metrics' }).click();
  const metricsDialog = page.getByRole('dialog');
  await metricsDialog.getByText('Enable detailed route metrics').click();
  await metricsDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Successfully updated the default route metrics of stage $default.');

  const stagePath = `/apigateway/http-apis/${await httpApiId()}/stages/${encodeURIComponent('$default')}`;
  const { stage } = await (await api('GET', stagePath)).json();
  const settings = stage.defaultRouteSettings;
  const keptThrottling = settings.throttlingBurstLimit === Number(THROTTLING_BURST_LIMIT);
  if (!keptThrottling || !settings.detailedMetricsEnabled) {
    throw new Error(`Unexpected default route settings: ${JSON.stringify(settings)}`);
  }
  log(`Default route settings kept both changes: ${JSON.stringify(settings)}`);
}

async function createRestApi(page) {
  log(`Create REST API ${restApiName}`);
  await openPage(
    page,
    `${BASE_URL}/apigateway/apis/create`,
    page.getByRole('heading', { level: 1, name: 'Choose an API type' }),
  );
  await page.getByRole('button', { name: 'Build REST API' }).click();
  await page.getByRole('heading', { level: 1, name: /Create REST API/ }).waitFor();
  await page.getByPlaceholder('My REST API').fill(restApiName);
  await screenshot(page, 'rest-create');
  await page.getByRole('button', { name: 'Create API', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: restApiName }).waitFor();

  log('Create resource /pets and a Lambda proxy GET method');
  await page.getByRole('button', { name: 'Create resource' }).first().click();
  await page.getByRole('textbox', { name: 'Resource name' }).fill('pets');
  await screenshot(page, 'rest-create-resource');
  await page.getByRole('button', { name: 'Create resource', exact: true }).last().click();
  await expectFlash(page, 'Resource /pets created successfully.');
  await page.getByRole('button', { name: 'Create method' }).first().click();
  await page.getByRole('heading', { name: 'Method details' }).waitFor();
  await chooseSelectOption(page, /Method type/, 'GET');
  await enterFunction(page);
  await screenshot(page, 'rest-create-method');
  await page.getByRole('button', { name: 'Create method', exact: true }).last().click();
  await expectFlash(page, 'Method GET created on /pets.');
  await screenshot(page, 'rest-method');

  log('Test the method through TestInvokeMethod');
  await page.getByRole('tab', { name: 'Test' }).click();
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await page.getByText('from lambda').first().waitFor({ timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'rest-method-test');

  log('Deploy to a new stage "test"');
  await page.getByRole('button', { name: 'Deploy API' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Stage name' }).fill('test');
  await screenshot(page, 'rest-deploy-dialog');
  await dialog.getByRole('button', { name: 'Deploy', exact: true }).click();
  await expectFlash(page, 'Successfully deployed to stage test.');
  log('REST API side navigation');
  await (await showSideNavigation(page)).getByRole('link', { name: /^API: / }).waitFor();
  await clickSideNavigationLink(page, 'Stages');
  // The stage list is a radio group that selects through the URL; the chosen stage's details
  // show its invoke URL
  await page
    .getByRole('radiogroup', { name: 'Stages' })
    .getByRole('radio', { name: 'test' })
    .click();
  await page.waitForURL(/[?&]stage=test/);
  const invokeUrl = await page
    .getByRole('main')
    .getByText(/_aws\/execute-api\/[^/]+\/test$/)
    .last()
    .innerText();
  await screenshot(page, 'rest-stages');
  await expectLambdaAnswer(`${invokeUrl.trim()}/pets`);

  log('Tag the REST API on its API settings page');
  await clickSideNavigationLink(page, 'API settings');
  await page.getByRole('heading', { name: 'API details' }).waitFor();
  await page.getByText('This API has no tags.').waitFor();
  const restApiId = await apiIdByName(restApiName);
  await addSmokeTag(page, restApiName, `/apigateway/rest-apis/${restApiId}/tags`);
  await screenshot(page, 'rest-api-settings');
}

async function deleteApis(page) {
  log('Delete both APIs from the APIs list');
  await openPage(
    page,
    `${BASE_URL}/apigateway/apis`,
    page.getByRole('link', { name: httpApiName }),
  );
  await page.getByRole('checkbox', { name: `Select ${httpApiName}` }).check();
  await page.getByRole('checkbox', { name: `Select ${restApiName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('confirm');
  await screenshot(page, 'delete-apis');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Successfully deleted 2 APIs.');
  await page.getByRole('link', { name: httpApiName }).waitFor({ state: 'detached' });
}

async function cleanUp() {
  const response = await api('GET', '/apigateway/apis').catch(() => null);
  const apis = response?.ok ? (await response.json()).apis : [];
  for (const leftover of apis.filter((item) => item.name.endsWith(suffix))) {
    const kind = leftover.protocol === 'REST' ? 'rest-apis' : 'http-apis';
    await api('DELETE', `/apigateway/${kind}/${leftover.id}`).catch(() => {});
  }
  await lambda.send(new DeleteFunctionCommand({ FunctionName: functionName })).catch(() => {});
  await iam.send(new DeleteRoleCommand({ RoleName: functionName })).catch(() => {});
}

async function run() {
  await createFunction();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await createHttpApi(page);
    await tagHttpApi(page);
    const invokeUrl = await checkHttpApi(page);
    await configureCors(page, invokeUrl);
    await reimportDefinition(page, invokeUrl);
    await editStageSettings(page, invokeUrl);
    await createRestApi(page);
    await deleteApis(page);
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
  await cleanUp();
}

if (problems.length > 0) {
  console.error(`[apigateway smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
