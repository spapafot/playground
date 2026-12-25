// Browser smoke test for the Cognito applications area: app clients (create, details, secrets,
// both edit pages, delete), resource servers (create, edit, delete), the domain and issuer
// (create, edit, delete) and managed login (styles, terms documents, the classic CSS). Needs the
// API, the web dev server and the emulator running. It creates one user pool with the SDK,
// drives every page in the browser and deletes the pool and everything in it at the end.
// Usage: node scripts/smoke/cognito-applications.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const CSS = '.banner-customizable { background-color: #262420; }';

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cognito-applications');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-cog-apps-smoke-${suffix}`;
const names = {
  pool: prefix,
  webClient: `${prefix}-web`,
  m2mClient: `${prefix}-m2m`,
  resourceServer: `${prefix}-api`,
  resourceServerRenamed: `${prefix}-api-2`,
  identifier: `https://${prefix}.example.com`,
  domain: prefix,
};

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let poolId = '';

function log(message) {
  console.log(`[cognito-applications smoke] ${message}`);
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

function createCognitoClient() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return new CognitoIdentityProviderClient({
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  });
}

const cognito = createCognitoClient();

function poolPage(section) {
  return `${BASE_URL}/cognito/user-pools/${poolId}/${section}`;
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
      'applications/app-clients',
      'applications/app-clients/create',
      'applications/resource-servers',
      'applications/resource-servers/create',
      'branding/domain',
      'branding/domain/cognito/create',
      'branding/managed-login',
      'branding/managed-login/styles/create',
      'branding/managed-login/terms/create',
      'branding/managed-login/hosted-ui/edit',
    ]) {
      await page.goto(poolPage(section));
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

async function expectTitle(page, start) {
  const title = await page.title();
  if (!title.startsWith(start)) throw new Error(`Unexpected document title: ${title}`);
}

async function confirmTyped(page, dialogName, text) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('textbox').fill(text);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function confirmDelete(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function createPool() {
  const created = await cognito.send(
    new CreateUserPoolCommand({ PoolName: names.pool, UsernameAttributes: ['email'] }),
  );
  poolId = created.UserPool?.Id ?? '';
  if (!poolId) throw new Error('CreateUserPool returned no pool ID.');
  log(`Created user pool ${poolId}`);
}

async function createWebClient(page) {
  log('App clients list (empty)');
  await openPage(
    page,
    poolPage('applications/app-clients'),
    page.getByRole('heading', { level: 1, name: /App clients and analytics/ }),
  );
  await expectTitle(page, `App clients | ${poolId}`);
  await page.getByText('No app clients', { exact: true }).waitFor();
  await screenshot(page, 'app-clients-empty');

  log('Create app client: traditional web application');
  await page.getByRole('button', { name: 'Create app client' }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Create app client' }).waitFor();
  await page.getByLabel('App client name', { exact: true }).fill(names.webClient);
  await page.getByLabel('Return URL', { exact: true }).fill('https://example.com/callback');
  await screenshot(page, 'create-web-client');
  await page.getByRole('button', { name: 'Create app client', exact: true }).click();
  await expectFlash(page, `App client ${names.webClient} created.`);
  await page.getByRole('heading', { level: 1, name: `App client: ${names.webClient}` }).waitFor();
  await page.getByText('Authorization code grant').waitFor();
  await page.getByText('Choice-based sign-in').waitFor();
  await page.getByRole('button', { name: 'Show client secret' }).click();
  await page.getByRole('button', { name: 'Copy Client secret' }).waitFor();
  await page.getByRole('button', { name: 'Hide client secret' }).waitFor();
  await screenshot(page, 'web-client-detail');
}

async function rotateSecrets(page) {
  log('Add and delete a client secret');
  await page.getByRole('button', { name: 'Add client secret' }).click();
  await expectFlash(page, 'Client secret added');
  const secrets = page.getByRole('table', { name: 'Client secrets' });
  await secrets.getByRole('radio').nth(1).waitFor();
  await secrets.getByRole('radio').nth(1).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDelete(page, 'Delete client secret?');
  await expectFlash(page, 'Client secret deleted.');
  await screenshot(page, 'client-secrets');
}

async function editWebClient(page) {
  log('Edit app client information');
  await page.getByRole('button', { name: 'Edit app client information' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit app client information' }).waitFor();
  await page.getByRole('spinbutton', { name: /Refresh token expiration/ }).fill('7');
  await page.getByRole('checkbox', { name: /Sign in with username and password/ }).check();
  await screenshot(page, 'edit-client-information');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `App client ${names.webClient} updated.`);
  await page.getByText('7 days').waitFor();
  // The information save must leave the login pages alone
  await page.getByText('https://example.com/callback').waitFor();

  log('Edit attribute permissions');
  await page.getByRole('button', { name: 'Edit attribute permissions' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit attribute permissions' }).waitFor();
  await page.getByRole('checkbox', { name: 'Read birthdate' }).uncheck();
  await page.getByRole('checkbox', { name: 'Write address' }).uncheck();
  await screenshot(page, 'edit-attribute-permissions');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, /^Attribute permissions of .* updated\.$/);
  await page.getByRole('row', { name: 'address Yes No', exact: true }).waitFor();
  await page.getByRole('row', { name: 'birthdate No Yes', exact: true }).waitFor();

  log('Edit login pages');
  await page.getByRole('button', { name: 'Edit login pages' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit login pages' }).waitFor();
  await page.getByRole('button', { name: 'Add URL' }).nth(1).click();
  await page.getByLabel('Sign-out URL 1', { exact: true }).fill('https://example.com/signed-out');
  await page.getByRole('checkbox', { name: /^Profile/ }).check();
  await screenshot(page, 'edit-login-pages');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Login pages of ${names.webClient} updated.`);
  await page.getByText('https://example.com/signed-out').waitFor();
  await page.getByText('7 days').waitFor();
}

async function resourceServers(page) {
  log('Create resource server');
  await openPage(
    page,
    poolPage('applications/resource-servers'),
    page.getByRole('heading', { level: 1, name: 'Resource servers' }),
  );
  await page.getByText('No resource servers', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Create resource server' }).last().click();
  await page.getByLabel('Resource server name', { exact: true }).fill(names.resourceServer);
  await page.getByLabel('Resource server identifier', { exact: true }).fill(names.identifier);
  await page.getByRole('button', { name: 'Add custom scope' }).click();
  await page.getByLabel('Scope name 1', { exact: true }).fill('read');
  await page.getByLabel('Description 1', { exact: true }).fill('Read access');
  await screenshot(page, 'create-resource-server');
  await page.getByRole('button', { name: 'Create resource server', exact: true }).click();
  await expectFlash(page, `Resource server ${names.resourceServer} created.`);
  await page.getByText(names.identifier).waitFor();

  log('Edit resource server');
  await page.getByRole('radio', { name: `Select ${names.resourceServer}` }).click();
  await page.getByRole('link', { name: 'Edit resource servers' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit resource server' }).waitFor();
  await page.getByLabel('Resource server name', { exact: true }).fill(names.resourceServerRenamed);
  await page.getByRole('button', { name: 'Add custom scope' }).click();
  await page.getByLabel('Scope name 2', { exact: true }).fill('write');
  await page.getByLabel('Description 2', { exact: true }).fill('Write access');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Resource server ${names.resourceServerRenamed} updated.`);
  await page.getByText('read, write').waitFor();
  await screenshot(page, 'resource-servers');
}

async function createMachineClient(page) {
  log('Create app client: machine-to-machine');
  await openPage(
    page,
    poolPage('applications/app-clients/create'),
    page.getByRole('heading', { level: 1, name: 'Create app client' }),
  );
  await page.getByRole('radio', { name: /Machine-to-machine application/ }).click();
  await page.getByLabel('App client name', { exact: true }).fill(names.m2mClient);
  await page.getByRole('button', { name: /Select custom scopes/ }).click();
  await page.getByRole('option', { name: new RegExp(`${names.identifier}/read`) }).click();
  await page.keyboard.press('Escape');
  await screenshot(page, 'create-m2m-client');
  await page.getByRole('button', { name: 'Create app client', exact: true }).click();
  await expectFlash(page, `App client ${names.m2mClient} created.`);
  await page.getByText('Client credentials').waitFor();
  await page.getByText(`${names.identifier}/read`).waitFor();
}

async function domainAndIssuer(page) {
  log('Create Cognito domain');
  await openPage(
    page,
    poolPage('branding/domain'),
    page.getByRole('heading', { level: 1, name: 'Domain' }),
  );
  await page.getByRole('button', { name: 'Create Cognito domain' }).click();
  await page.getByLabel('Cognito domain', { exact: true }).fill(names.domain);
  await screenshot(page, 'create-domain');
  await page.getByRole('button', { name: 'Create Cognito domain', exact: true }).click();
  const domainUrl = `https://${names.domain}.auth.${REGION}.amazoncognito.com`;
  await expectFlash(page, `Domain ${domainUrl} created.`);
  await page.getByText(domainUrl).first().waitFor();

  log('Edit Cognito domain');
  await page.getByRole('button', { name: 'Edit Cognito domain' }).click();
  await page.getByRole('radio', { name: /Hosted UI \(classic\)/ }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Domain ${names.domain} updated.`);
  await page.getByText('Hosted UI (classic)').first().waitFor();

  log('Edit issuer');
  await page.getByRole('button', { name: 'Edit issuer' }).click();
  await page.getByRole('radio', { name: /Updated/ }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Issuer updated.');
  await page.getByText('Updated', { exact: true }).waitFor();
  await screenshot(page, 'domain');
}

async function managedLogin(page) {
  log('Create a style');
  await openPage(
    page,
    poolPage('branding/managed-login'),
    page.getByRole('heading', { level: 1, name: 'Managed login' }),
  );
  await page.getByRole('link', { name: 'Update version' }).waitFor();
  await page.getByRole('button', { name: 'Create a style' }).last().click();
  await page.getByRole('button', { name: /Choose an app client/ }).click();
  await page.getByRole('option', { name: new RegExp(names.webClient) }).click();
  await page.getByRole('button', { name: 'Create style', exact: true }).click();
  await expectFlash(page, `Style for ${names.webClient} created.`);
  const styles = page.getByRole('table', { name: 'Styles' });
  await styles.getByRole('link', { name: names.webClient }).waitFor();

  log('Create terms document');
  await page.getByRole('button', { name: 'Create terms document' }).last().click();
  await page.getByRole('button', { name: /Choose an app client/ }).click();
  await page.getByRole('option', { name: new RegExp(names.webClient) }).click();
  await page.getByRole('radio', { name: /Privacy policy/ }).click();
  await page.getByLabel('Link URL', { exact: true }).fill('https://example.com/privacy');
  await page.getByRole('button', { name: 'Create terms document', exact: true }).click();
  await expectFlash(page, 'Privacy policy document created.');
  const terms = page.getByRole('table', { name: 'Terms documents' });
  await terms.getByText('Privacy policy').waitFor();
  await screenshot(page, 'managed-login');

  log('Delete terms document and style');
  await terms.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
  await confirmDelete(page, 'Delete terms document?');
  await expectFlash(page, 'deleted.');
  await terms.getByText('No terms documents', { exact: true }).waitFor();
  await styles.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  await confirmDelete(page, 'Delete style?');
  await styles.getByText('No styles', { exact: true }).waitFor();

  log('Hosted UI (classic) CSS');
  await page.getByRole('tab', { name: 'Hosted UI (classic)' }).click();
  await page.getByText('No CSS customization.').waitFor();
  await page.getByRole('button', { name: 'Edit Hosted UI (classic) customization' }).click();
  await page.getByRole('heading', { level: 1, name: /Edit Hosted UI/ }).waitFor();
  // The ace editor takes keyboard input once focused
  await page.locator('.ace_text-input').focus();
  await page.keyboard.insertText(CSS);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Hosted UI (classic) customization updated.');
  await page.getByText(CSS).waitFor();
  await screenshot(page, 'hosted-ui');
}

async function deleteEverything(page) {
  log('Delete Cognito domain');
  await openPage(
    page,
    poolPage('branding/domain'),
    page.getByRole('heading', { level: 1, name: 'Domain' }),
  );
  await page.getByRole('button', { name: 'Delete Cognito domain' }).click();
  await confirmTyped(page, 'Delete Cognito domain?', names.domain);
  await expectFlash(page, `Domain ${names.domain} deleted.`);
  await page.getByRole('button', { name: 'Create Cognito domain' }).waitFor();

  log('Delete resource server');
  await openPage(
    page,
    poolPage('applications/resource-servers'),
    page.getByRole('heading', { level: 1, name: 'Resource servers' }),
  );
  await page.getByRole('radio', { name: `Select ${names.resourceServerRenamed}` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDelete(page, `Delete resource server ${names.resourceServerRenamed}?`);
  await expectFlash(page, `Resource server ${names.resourceServerRenamed} deleted.`);

  log('Delete app clients');
  await openPage(
    page,
    poolPage('applications/app-clients'),
    page.getByRole('heading', { level: 1, name: /App clients and analytics/ }),
  );
  for (const clientName of [names.webClient, names.m2mClient]) {
    await page.getByRole('radio', { name: `Select ${clientName}` }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmTyped(page, `Delete app client ${clientName}?`, clientName);
    await expectFlash(page, `App client ${clientName} deleted.`);
  }
  await page.getByText('No app clients', { exact: true }).waitFor();
  await screenshot(page, 'app-clients-after-delete');
}

async function cleanUp() {
  if (!poolId) return;
  const ignore = () => {};
  const described = await cognito
    .send(new DescribeUserPoolCommand({ UserPoolId: poolId }))
    .catch(() => null);
  const domain = described?.UserPool?.Domain;
  if (domain) {
    await cognito
      .send(new DeleteUserPoolDomainCommand({ UserPoolId: poolId, Domain: domain }))
      .catch(ignore);
  }
  await cognito.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
  log(`Deleted user pool ${poolId}`);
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
    await createWebClient(page);
    await rotateSecrets(page);
    await editWebClient(page);
    await resourceServers(page);
    await createMachineClient(page);
    await domainAndIssuer(page);
    await managedLogin(page);
    await deleteEverything(page);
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
  console.error(`[cognito-applications smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
