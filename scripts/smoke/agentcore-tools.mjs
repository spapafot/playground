// Browser smoke test for the AgentCore tools area: Browser (built-in and custom browsers,
// profiles), Code Interpreter (the built-in one), Gateways (create with JWT, edit to IAM, Lambda, MCP
// server and OpenAPI targets, synchronize, the delete guard for targets, delete) and configuration
// bundles (create, details, delete). Needs the API, the web dev server and the emulator running.
// Everything it creates is deleted at the end, through the UI first and the API as a fallback.
// Usage: node scripts/smoke/agentcore-tools.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { expectTitle } from './lib/expect-title.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const BROWSER_ID_IN_URL = /\/bedrock-agentcore\/browser\/([^/?]+)$/;
const GATEWAY_ID_IN_URL = /\/bedrock-agentcore\/gateways\/([^/?]+)$/;
const BUNDLE_ID_IN_URL = /\/bedrock-agentcore\/gateways\/configuration-bundles\/([^/?]+)$/;
const DISCOVERY_URL = 'https://issuer.example.com/.well-known/openid-configuration';
const MCP_ENDPOINT = 'https://mcp.example.com/mcp';
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'agentcore-tools');
mkdirSync(screenshotDirectory, { recursive: true });

// Browsers, profiles and bundles allow letters, digits and underscores; the rest hyphens
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const underscorePrefix = 'lc_agentcore_tools_smoke';
const hyphenPrefix = 'lc-agentcore-tools-smoke';
const browserName = `${underscorePrefix}_${suffix}`;
const profileName = `${underscorePrefix}_p_${suffix}`;
const bundleName = `${underscorePrefix}_${suffix}`;
const sessionName = `${hyphenPrefix}-${suffix}`;
const gatewayName = `${hyphenPrefix}-${suffix}`;
const lambdaTargetName = 'lc-agentcore-tools-lambda';
/** The name before the target is edited. */
const addedTargetName = 'lc-agentcore-tools-added';
const mcpTargetName = 'lc-agentcore-tools-mcp';
const openApiTargetName = 'lc-agentcore-tools-openapi';
const apiKeyName = `${hyphenPrefix}-key-${suffix}`;
const functionName = `${hyphenPrefix}-${suffix}`;
const gatewayRoleName = `${hyphenPrefix}-gw-${suffix}`;
const browserRoleName = `${hyphenPrefix}-br-${suffix}`;
// The emulator refuses a recording location in a bucket that does not exist
const recordingBucket = `${hyphenPrefix}-rec-${suffix}`;
const lambdaRoleName = `${hyphenPrefix}-fn-${suffix}`;
const componentId = `arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/${hyphenPrefix}-component`;

// The answer to the deletion of a gateway that has targets
const GATEWAY_REFUSAL = /DELETE \S+\/gateways\/[^/]+ -> 4\d\d$/;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let isRefusalExpected = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let functionArn = '';
let apiKeyArn = '';

function log(message) {
  console.log(`[agentcore-tools smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (isRefusalExpected && GATEWAY_REFUSAL.test(problem)) return;
  if (!isWarmingUp) problems.push(problem);
}

async function api(apiPath, init) {
  const response = await fetch(`${API_URL}${apiPath}`, init);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

function jsonInit(method, body) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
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
    if (!url.includes('/api/') || response.status() < 400) return;
    recordProblem(`API ${response.request().method()} ${url} -> ${response.status()}`);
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
    for (const warmUpPath of [
      '/bedrock-agentcore/browser',
      '/bedrock-agentcore/browser/create',
      '/bedrock-agentcore/browser/profiles/create',
      '/bedrock-agentcore/code-interpreter',
      '/bedrock-agentcore/gateways',
      '/bedrock-agentcore/gateways/create',
      '/bedrock-agentcore/gateways/configuration-bundles/create',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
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

/** Waits until a form has moved on to the new resource's page and returns its id. */
async function waitForResourcePage(page, pattern) {
  await page.waitForURL((url) => {
    const id = pattern.exec(url.pathname)?.[1];
    return id !== undefined && id !== 'create' && id !== 'configuration-bundles';
  });
  return decodeURIComponent(pattern.exec(new URL(page.url()).pathname)?.[1] ?? '');
}

async function confirmTypedDelete(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function prepareData() {
  log(`Creating bucket ${recordingBucket} for the browser recordings`);
  await api('/s3/buckets', jsonInit('POST', { name: recordingBucket }));
  log(`Creating Lambda function ${functionName} for the Lambda target`);
  const { role } = await api(
    '/iam/roles',
    jsonInit('POST', { roleName: lambdaRoleName, trustPolicy: LAMBDA_TRUST_POLICY }),
  );
  const created = await api(
    '/lambda/functions',
    jsonInit('POST', {
      functionName,
      runtime: 'nodejs22.x',
      architecture: 'x86_64',
      executionRole: { type: 'existing', roleArn: role.arn },
    }),
  );
  functionArn = created.function.functionArn;
  log(`Creating API key ${apiKeyName} for the OpenAPI target`);
  const { credentialProvider } = await api(
    '/bedrock-agentcore/api-key-credential-providers',
    jsonInit('POST', { name: apiKeyName, apiKey: 'not-a-real-key' }),
  );
  apiKeyArn = credentialProvider.arn;
}

/** The tags of a details page are in a closed section. */
async function openTags(page) {
  await page.getByRole('button', { name: /^Tags/ }).click();
  await page.getByRole('row', { name: 'team support' }).waitFor();
}

async function addTag(page) {
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('team');
  await page.getByPlaceholder('Enter value').fill('support');
}

/** Changes the tag of addTag on a details page. */
async function changeTag(page) {
  await openTags(page);
  await page.getByRole('button', { name: 'Manage tags' }).click();
  await page.getByRole('dialog').getByPlaceholder('Enter value').fill('sales');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Tags updated.');
  await page.getByRole('row', { name: 'team sales' }).waitFor();
}

async function browserPages(page) {
  log('Browser: built-in browser');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/browser`,
    page.getByRole('link', { name: 'AgentCore Browser Tool', exact: true }),
  );
  await expectTitle(page, 'Browser | Amazon Bedrock AgentCore');
  await screenshot(page, 'browsers');

  log('Create a browser with session recording and a new execution role');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Create browser' }).waitFor();
  await page.getByPlaceholder('Enter name').fill(browserName);
  await page.getByPlaceholder('Enter description').fill('Playground smoke test');
  await page.getByRole('checkbox', { name: /Enable session recording/ }).check();
  await page
    .getByRole('textbox', { name: 'S3 location' })
    .fill(`s3://${recordingBucket}/sessions/`);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(browserRoleName);
  await addTag(page);
  await screenshot(page, 'browser-create');
  await page.getByRole('button', { name: 'Create browser', exact: true }).click();
  const browserId = await waitForResourcePage(page, BROWSER_ID_IN_URL);
  await expectFlash(page, `Browser ${browserName} created.`);
  await page.getByRole('heading', { level: 1, name: browserName }).waitFor();
  await page.getByText('Enabled', { exact: true }).waitFor();
  await page.getByText(`s3://${recordingBucket}/sessions/`).waitFor();
  await openTags(page);
  await screenshot(page, 'browser-detail');
  await browserSession(page);

  log(`Delete browser ${browserId}`);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${browserName}?`);
  await expectFlash(page, `Browser ${browserName} deleted.`);
  await page.waitForURL((url) => url.pathname === '/bedrock-agentcore/browser');

  log('Profiles: create and delete');
  await page.getByRole('tab', { name: 'Profiles' }).click();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Create profile' }).waitFor();
  await page.getByPlaceholder('Enter name').fill(profileName);
  await page.getByPlaceholder('Enter description').fill('Playground smoke test');
  await addTag(page);
  await page.getByRole('button', { name: 'Create profile', exact: true }).click();
  await expectFlash(page, `Profile ${profileName} created.`);
  await page.getByRole('radio', { name: `Select ${profileName}` }).check();
  await screenshot(page, 'profiles');
  await page.getByRole('link', { name: profileName }).click();
  await changeTag(page);
  await screenshot(page, 'profile-detail');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${profileName}?`);
  await expectFlash(page, `Profile ${profileName} deleted.`);
}

async function fillCode(page, code) {
  const editor = page.locator('.ace_editor').first();
  await editor.click();
  await page.keyboard.press('Control+A');
  // Pasted text is not auto-closed or indented by the editor, typed text is
  await page.keyboard.insertText(code);
  // The code editor reports changes after a short delay
  await page.waitForTimeout(EDITOR_SETTLE_MS);
}

async function startSession(page) {
  await page.getByRole('button', { name: 'Start session' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Start session' });
  await dialog.getByLabel(/Session name/).fill(sessionName);
  await dialog.getByRole('button', { name: 'Start session' }).click();
  await expectFlash(page, /Session \S+ was started\./);
}

async function browserSession(page) {
  await startSession(page);
  const row = page.getByRole('row').filter({ hasText: sessionName });
  await row.getByText('Ready').waitFor();
  await row.getByRole('radio').click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await row.getByText('Terminated').waitFor();
  await screenshot(page, 'browser-sessions');
  log('A browser session was started and stopped');
}

/** Runs code twice in one session: the second run reads a variable of the first. */
async function codeSession(page) {
  await startSession(page);
  await page.getByRole('heading', { level: 1, name: sessionName }).waitFor();
  const run = page.getByRole('button', { name: 'Run', exact: true });
  await fillCode(page, 'answer = 41');
  await run.click();
  await page.getByText('The code printed nothing.').waitFor();
  await fillCode(page, 'print("answer:", answer + 1)');
  await run.click();
  await page.getByLabel('Output', { exact: true }).getByText('answer: 42').waitFor();
  await screenshot(page, 'code-session');
  await page.getByRole('button', { name: 'Stop session' }).click();
  await page.getByText('This session has ended').waitFor();
  await screenshot(page, 'code-session-ended');
  log('Code ran in a session of the code interpreter');
}

async function codeInterpreterPages(page) {
  log('Code interpreter: the built-in tool and its details');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/code-interpreter`,
    page.getByRole('link', { name: 'AgentCore Code Interpreter', exact: true }),
  );
  await expectTitle(page, 'Code Interpreter | Amazon Bedrock AgentCore');
  await screenshot(page, 'code-interpreter');
  await page.getByRole('link', { name: 'AgentCore Code Interpreter', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'AgentCore Code Interpreter' }).waitFor();
  await page.getByText('Sandbox', { exact: true }).waitFor();
  await screenshot(page, 'code-interpreter-detail');
  await codeSession(page);
}

async function gatewayPages(page) {
  log('Gateways: create a JWT gateway with a new service role');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/gateways`,
    page.getByRole('heading', { name: /^Gateways/ }),
  );
  await expectTitle(page, 'Gateways | Amazon Bedrock AgentCore');
  await screenshot(page, 'gateways');
  await page.getByRole('button', { name: 'Create Gateway' }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Create gateway' }).waitFor();
  await page.getByPlaceholder('Enter gateway name').fill(gatewayName);
  await page.getByRole('radio', { name: /Use JSON Web Tokens/ }).check();
  await page
    .getByPlaceholder('https://<issuer>/.well-known/openid-configuration')
    .fill(DISCOVERY_URL);
  await page.getByPlaceholder('Enter client IDs').fill('lc-client-1, lc-client-2');
  await page.getByRole('textbox', { name: 'Service role name' }).fill(gatewayRoleName);
  await screenshot(page, 'gateway-create');
  await page.getByRole('button', { name: 'Create gateway', exact: true }).click();
  const gatewayId = await waitForResourcePage(page, GATEWAY_ID_IN_URL);
  await expectFlash(page, `Gateway ${gatewayName} created.`);
  await page.getByText('lc-client-1, lc-client-2').waitFor();
  log(`Waiting for gateway ${gatewayId} to be ready (the page refreshes by itself)`);
  await page.getByText('Ready', { exact: true }).first().waitFor();

  log('Edit the gateway: IAM permissions and a description');
  await page.getByRole('button', { name: 'Edit gateway details' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit gateway' }).waitFor();
  await page.getByRole('radio', { name: /Use IAM permissions/ }).check();
  await page.getByPlaceholder('Enter description').fill('Playground smoke test');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Gateway ${gatewayName} updated.`);
  await page.getByText('IAM permissions', { exact: true }).waitFor();
  await page.getByText('Ready', { exact: true }).first().waitFor();

  log('Add a Lambda target');
  await page.getByRole('button', { name: 'Add target' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Add target' }).waitFor();
  await page.getByPlaceholder('Enter target name').fill(addedTargetName);
  await page
    .getByPlaceholder('arn:aws:lambda:us-east-1:<account>:function:<name>')
    .fill(functionArn);
  await screenshot(page, 'target-add-lambda');
  await page.getByRole('button', { name: 'Add target', exact: true }).click();
  await expectFlash(page, `Target ${addedTargetName} added.`);
  await page.getByRole('link', { name: addedTargetName, exact: true }).waitFor();

  log('Edit the Lambda target: another name and description');
  await page.getByRole('radio', { name: `Select ${addedTargetName}` }).check();
  await page.getByRole('button', { name: 'Edit target' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit target' }).waitFor();
  await page.getByPlaceholder('Enter target name').fill(lambdaTargetName);
  await page.getByPlaceholder('Enter description').fill('Playground smoke test');
  await screenshot(page, 'target-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Target ${lambdaTargetName} updated.`);
  await page.getByRole('heading', { level: 1, name: lambdaTargetName }).waitFor();
  await page.getByText('Playground smoke test').waitFor();
  await page.getByText(functionArn).waitFor();
  await page.getByRole('link', { name: gatewayName, exact: true }).click();

  log('Add an MCP server target (the emulator cannot reach it, so it ends Failed)');
  await page.getByRole('button', { name: 'Add target' }).first().click();
  await page.getByPlaceholder('Enter target name').fill(mcpTargetName);
  await page.getByRole('radio', { name: /MCP server/ }).check();
  await page.getByPlaceholder('https://<server>/mcp').fill(MCP_ENDPOINT);
  await page.getByRole('button', { name: 'Add target', exact: true }).click();
  await expectFlash(page, `Target ${mcpTargetName} added.`);
  await page.getByText('Failed', { exact: true }).first().waitFor();
  await screenshot(page, 'gateway-detail');

  log('Synchronize the MCP server target from its page');
  await page.getByRole('link', { name: mcpTargetName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: mcpTargetName }).waitFor();
  await page.getByText(/did not respond to the tool discovery request/).waitFor();
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await expectFlash(page, `Synchronizing target ${mcpTargetName}.`);
  await screenshot(page, 'target-detail');

  log('Add an OpenAPI target with an API key from the list');
  await page.getByRole('link', { name: gatewayName, exact: true }).click();
  await page.getByRole('button', { name: 'Add target' }).first().click();
  await page.getByPlaceholder('Enter target name').fill(openApiTargetName);
  await page.getByRole('radio', { name: /OpenAPI schema/ }).check();
  await page.getByRole('radio', { name: 'API key' }).check();
  await page.getByRole('button', { name: /^API key credential provider/ }).click();
  await page.getByRole('option', { name: 'Enter ARN' }).click();
  await page
    .getByRole('textbox', { name: 'API key credential provider ARN' })
    .fill(apiKeyArn.replace('/apikeycredentialprovider/', '/oauth2credentialprovider/'));
  await page.getByRole('button', { name: 'Add target', exact: true }).click();
  await page.getByText('Choose an API key or enter its ARN.').waitFor();
  await page.getByRole('button', { name: /^API key credential provider/ }).click();
  await page.getByRole('option', { name: new RegExp(apiKeyName) }).click();
  await screenshot(page, 'target-add-openapi');
  await page.getByRole('button', { name: 'Add target', exact: true }).click();
  await expectFlash(page, `Target ${openApiTargetName} added.`);
  await page.getByRole('link', { name: openApiTargetName, exact: true }).click();
  await page.getByText(apiKeyArn, { exact: true }).waitFor();

  log('The gateway cannot be deleted while it has targets');
  await page.getByRole('link', { name: gatewayName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: gatewayName }).waitFor();
  await page.getByText('Failed', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const guard = page.getByRole('dialog', { name: `Delete ${gatewayName}?` });
  isRefusalExpected = true;
  await guard.getByRole('textbox').fill('delete');
  await guard.getByRole('button', { name: 'Delete', exact: true }).click();
  await guard.getByText(/targets/).waitFor();
  await screenshot(page, 'gateway-delete-refused');
  isRefusalExpected = false;
  await guard.getByRole('button', { name: 'Cancel' }).click();

  log('Delete the targets, then the gateway');
  await page.getByRole('link', { name: lambdaTargetName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: lambdaTargetName }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${lambdaTargetName}?`);
  await expectFlash(page, `Target ${lambdaTargetName} deleted.`);
  await page.getByRole('heading', { level: 1, name: gatewayName }).waitFor();
  for (const targetName of [mcpTargetName, openApiTargetName]) {
    await page.getByRole('radio', { name: `Select ${targetName}` }).check();
    await page.getByRole('button', { name: 'Delete target' }).click();
    await confirmTypedDelete(page, `Delete ${targetName}?`);
    await expectFlash(page, `Target ${targetName} deleted.`);
  }
  await page.getByText('No targets', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${gatewayName}?`);
  await expectFlash(page, `Gateway ${gatewayName} deleted.`);
  await page.waitForURL((url) => url.pathname === '/bedrock-agentcore/gateways');
}

async function bundlePages(page) {
  log('Configuration bundles: create, details, delete');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/gateways?tab=configuration-bundles`,
    page.getByRole('heading', { name: /^Configuration bundles/ }),
  );
  await page.getByRole('button', { name: 'Create configuration bundle' }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Create configuration bundle' }).waitFor();
  await page.getByPlaceholder('Enter name').fill(bundleName);
  await page.getByPlaceholder('Enter commit message').fill('First version');
  await page.getByRole('radio', { name: /^Gateway/ }).check();
  await page.getByRole('combobox', { name: 'Gateway', exact: true }).fill(componentId);
  await addTag(page);
  await screenshot(page, 'bundle-create');
  await page.getByRole('button', { name: 'Create configuration bundle', exact: true }).click();
  const bundleId = await waitForResourcePage(page, BUNDLE_ID_IN_URL);
  await expectFlash(page, `Configuration bundle ${bundleName} created.`);
  await page.getByRole('heading', { level: 1, name: bundleName }).waitFor();
  await page.getByText('First version', { exact: true }).waitFor();
  await page.getByText(componentId, { exact: true }).first().waitFor();
  await openTags(page);
  await screenshot(page, 'bundle-detail');

  log('Edit the bundle: another configuration makes a second version');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit configuration bundle' }).waitFor();
  await fillCode(page, '{"model": "fast"}');
  await screenshot(page, 'bundle-edit');
  await page.getByRole('button', { name: 'Create as new version' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create new version in a branch' });
  await dialog.getByRole('textbox', { name: 'Commit message' }).fill('Second version');
  await screenshot(page, 'bundle-new-version');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Configuration bundle ${bundleName} updated.`);
  await page.getByRole('row', { name: /Mainline/ }).waitFor();
  await page.getByRole('row').filter({ hasText: 'Second version' }).waitFor();
  await screenshot(page, 'bundle-versions');
  const firstVersion = page.getByRole('row').filter({ hasText: 'First version' });
  await firstVersion.getByRole('link').click();
  await page.getByRole('heading', { name: 'Version details' }).waitFor();
  await page.getByText('First version', { exact: true }).waitFor();
  await screenshot(page, 'bundle-version');
  await page.getByRole('link', { name: bundleName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: bundleName }).waitFor();

  log(`Delete bundle ${bundleId}`);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${bundleName}`);
  await expectFlash(page, `Configuration bundle ${bundleName} deleted.`);
  await page
    .getByText('No configuration bundles found')
    .or(page.getByRole('heading', { name: /^Configuration bundles/ }))
    .first()
    .waitFor();
}

/** Deletes whatever the run left behind, found by name, so a failed step leaves nothing. */
async function cleanUp() {
  const { browsers } = await api('/bedrock-agentcore/browsers');
  for (const browser of browsers.filter((item) => item.name === browserName)) {
    await fetch(`${API_URL}/bedrock-agentcore/browsers/${browser.id}`, { method: 'DELETE' });
    log(`Cleaned up browser ${browser.id}`);
  }
  const { browserProfiles } = await api('/bedrock-agentcore/browser-profiles');
  for (const profile of browserProfiles.filter((item) => item.name === profileName)) {
    await fetch(`${API_URL}/bedrock-agentcore/browser-profiles/${profile.id}`, {
      method: 'DELETE',
    });
    log(`Cleaned up profile ${profile.id}`);
  }
  const { gateways } = await api('/bedrock-agentcore/gateways');
  for (const gateway of gateways.filter((item) => item.name === gatewayName)) {
    const { targets } = await api(`/bedrock-agentcore/gateways/${gateway.id}/targets`);
    for (const target of targets) {
      await fetch(`${API_URL}/bedrock-agentcore/gateways/${gateway.id}/targets/${target.id}`, {
        method: 'DELETE',
      });
    }
    // Targets take about a second to go
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await fetch(`${API_URL}/bedrock-agentcore/gateways/${gateway.id}`, { method: 'DELETE' });
    log(`Cleaned up gateway ${gateway.id}`);
  }
  const { configurationBundles } = await api('/bedrock-agentcore/configuration-bundles');
  for (const bundle of configurationBundles.filter((item) => item.name === bundleName)) {
    await fetch(`${API_URL}/bedrock-agentcore/configuration-bundles/${bundle.id}`, {
      method: 'DELETE',
    });
    log(`Cleaned up bundle ${bundle.id}`);
  }
  const apiKey = await fetch(
    `${API_URL}/bedrock-agentcore/api-key-credential-providers/${apiKeyName}`,
    { method: 'DELETE' },
  );
  log(`Cleaned up API key ${apiKeyName} (${apiKey.status})`);
  const lambda = await fetch(`${API_URL}/lambda/functions/${functionName}`, { method: 'DELETE' });
  log(`Cleaned up function ${functionName} (${lambda.status})`);
  for (const roleName of [gatewayRoleName, browserRoleName, lambdaRoleName]) {
    const role = await fetch(`${API_URL}/iam/roles/${roleName}`, { method: 'DELETE' });
    log(`Cleaned up role ${roleName} (${role.status})`);
  }
  // Creating the browser leaves the emulator's check object under the prefix
  await fetch(`${API_URL}/s3/buckets/${recordingBucket}/empty`, { method: 'POST' });
  const bucket = await fetch(`${API_URL}/s3/buckets/${recordingBucket}`, { method: 'DELETE' });
  log(`Cleaned up bucket ${recordingBucket} (${bucket.status})`);
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await prepareData();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await browserPages(page);
    await codeInterpreterPages(page);
    await gatewayPages(page);
    await bundlePages(page);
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
  console.error(`[agentcore-tools smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
