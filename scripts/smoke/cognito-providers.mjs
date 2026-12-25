// Browser smoke test for the Cognito providers area: social and custom identity providers (list,
// signing certificate, add Google / OIDC / SAML, details, edit, delete) and Lambda triggers on the
// Extensions page (add, versioned pre token generation, edit, delete). Needs the API, the web dev
// server and the emulator running. It creates one user pool with the SDK and one Lambda function
// through the Playground API, drives every page in the browser and deletes all of it at the end.
// Usage: node scripts/smoke/cognito-providers.mjs [screenshot directory]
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
const SAML_METADATA =
  '<?xml version="1.0"?><md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" ' +
  'entityID="https://idp.example.com"><md:IDPSSODescriptor ' +
  'protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol"><md:SingleSignOnService ' +
  'Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" ' +
  'Location="https://idp.example.com/sso"/></md:IDPSSODescriptor></md:EntityDescriptor>';
const ISSUER = 'https://issuer.example.com';

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cognito-providers');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-cog-prov-smoke-${suffix}`;
const names = {
  pool: prefix,
  lambdaFunction: `${prefix}-fn`,
  // Provider names have at most 32 characters; the pool is new, so short names are unique
  oidc: 'lc-cog-prov-oidc',
  saml: 'lc-cog-prov-saml',
};

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let poolId = '';
let createdFunction = null;
let kmsKey = null;

function log(message) {
  console.log(`[cognito-providers smoke] ${message}`);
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

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${apiPath} -> ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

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
      'authentication/social-and-custom-providers',
      'authentication/social-and-custom-providers/add',
      'authentication/extensions',
      'authentication/extensions/lambda/create',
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

async function createLambdaFunction() {
  const { function: lambdaFunction } = await api('POST', '/lambda/functions', {
    functionName: names.lambdaFunction,
    runtime: 'nodejs22.x',
    architecture: 'x86_64',
    executionRole: { type: 'create' },
  });
  createdFunction = lambdaFunction;
  log(`Created Lambda function ${lambdaFunction.functionName}`);
}

/** The key of the custom email sender, with the policy that KMS gives a key by default. */
async function createKmsKey() {
  const policy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: 'arn:aws:iam::000000000000:root' },
        Action: 'kms:*',
        Resource: '*',
      },
    ],
  });
  ({ key: kmsKey } = await api('POST', '/kms/keys', { alias: `${prefix}-key`, policy }));
  log(`Created KMS key ${kmsKey.keyId}`);
}

async function addMapping(page, row, userPoolAttribute, providerAttributeLabel, value) {
  await page.getByRole('button', { name: 'Add another attribute' }).click();
  await page.getByRole('button', { name: new RegExp(`User pool attribute ${row}`) }).click();
  await page.getByRole('option', { name: userPoolAttribute, exact: true }).click();
  await page.getByLabel(`${providerAttributeLabel} ${row}`, { exact: true }).fill(value);
}

async function providersList(page) {
  log('Providers list (empty) and the signing certificate');
  await openPage(
    page,
    poolPage('authentication/social-and-custom-providers'),
    page.getByRole('heading', { level: 1, name: 'Social and custom providers' }),
  );
  await expectTitle(page, `Social and external providers | ${poolId}`);
  await page.getByText('No identity providers', { exact: true }).waitFor();
  await screenshot(page, 'providers-empty');
  await page.getByRole('button', { name: 'View signing certificate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Signing certificate' });
  await dialog.getByText(/BEGIN CERTIFICATE/).waitFor();
  await screenshot(page, 'signing-certificate');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
}

async function addProviders(page) {
  log('Add Google with an attribute mapping');
  await page.getByRole('button', { name: 'Add identity provider' }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Add identity provider' }).waitFor();
  await page.getByLabel('Client ID', { exact: true }).fill('google-client');
  await page.getByLabel('Client secret', { exact: true }).fill('google-secret');
  await addMapping(page, 1, 'email', 'Google attribute', 'email');
  await screenshot(page, 'add-google');
  await page.getByRole('button', { name: 'Add identity provider', exact: true }).click();
  await expectFlash(page, 'Identity provider Google added.');

  log('Add an OIDC provider with manual endpoints');
  await page.getByRole('button', { name: 'Add identity provider' }).last().click();
  await page.getByRole('radio', { name: /^OpenID Connect/ }).click();
  await page.getByLabel('Provider name', { exact: true }).fill(names.oidc);
  await page.getByLabel('Client ID', { exact: true }).fill('oidc-client');
  await page.getByLabel('Client secret', { exact: true }).fill('oidc-secret');
  await page.getByRole('radio', { name: /Manual input/ }).click();
  await page.getByLabel('Issuer URL', { exact: true }).fill(ISSUER);
  await page.getByLabel('Authorization endpoint', { exact: true }).fill(`${ISSUER}/authorize`);
  await page.getByLabel('Token endpoint', { exact: true }).fill(`${ISSUER}/token`);
  await page.getByLabel('UserInfo endpoint', { exact: true }).fill(`${ISSUER}/userinfo`);
  await page.getByLabel('Jwks_uri endpoint', { exact: true }).fill(`${ISSUER}/jwks`);
  await page.getByRole('button', { name: 'Add identifier' }).click();
  await page.getByLabel('Identifier 1', { exact: true }).fill('example.com');
  await screenshot(page, 'add-oidc');
  await page.getByRole('button', { name: 'Add identity provider', exact: true }).click();
  await expectFlash(page, `Identity provider ${names.oidc} added.`);

  log('Add a SAML provider from a metadata document');
  await page.getByRole('button', { name: 'Add identity provider' }).last().click();
  await page.getByRole('radio', { name: /^SAML/ }).click();
  await page.getByLabel('Provider name', { exact: true }).fill(names.saml);
  await page.getByPlaceholder('<md:EntityDescriptor ...>').fill(SAML_METADATA);
  await page.getByRole('button', { name: 'Add identity provider', exact: true }).click();
  await expectFlash(page, `Identity provider ${names.saml} added.`);
  await page.getByRole('link', { name: names.saml }).waitFor();
  await page.getByText('OpenID Connect (OIDC)').waitFor();
  await screenshot(page, 'providers-list');
}

async function editProviders(page) {
  log('Google details and edit');
  await page.getByRole('link', { name: 'Google', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /Google/ }).waitFor();
  await expectTitle(page, `Google | ${poolId}`);
  await page.getByText('********').waitFor();
  await page.getByRole('rowheader', { name: 'username' }).waitFor();
  await screenshot(page, 'google-details');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit identity provider' }).waitFor();
  await page.getByLabel('Client secret', { exact: true }).fill('google-secret-2');
  await addMapping(page, 2, 'name', 'Google attribute', 'name');
  await screenshot(page, 'edit-google');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Identity provider Google updated.');
  await page.getByRole('rowheader', { name: 'name', exact: true }).waitFor();

  log('OIDC edit with manual endpoints');
  await openPage(
    page,
    poolPage(`authentication/social-and-custom-providers/details/${names.oidc}/edit`),
    page.getByRole('heading', { level: 1, name: 'Edit identity provider' }),
  );
  await page.getByLabel('Client ID', { exact: true }).fill('oidc-client-2');
  await page.getByLabel('Client secret', { exact: true }).fill('oidc-secret-2');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Identity provider ${names.oidc} updated.`);
  await page.getByText('oidc-client-2').waitFor();

  log('SAML details show the metadata document');
  await openPage(
    page,
    poolPage(`authentication/social-and-custom-providers/details/${names.saml}`),
    page.getByRole('heading', { level: 1, name: new RegExp(names.saml) }),
  );
  await page.getByLabel('Metadata document', { exact: true }).waitFor();
  await screenshot(page, 'saml-details');
}

async function deleteProviders(page) {
  log('Delete the providers');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDelete(page, `Delete identity provider ${names.saml}?`);
  await expectFlash(page, `Identity provider ${names.saml} deleted.`);
  await page.getByRole('heading', { level: 1, name: 'Social and custom providers' }).waitFor();
  for (const providerName of ['Google', names.oidc]) {
    await page.getByRole('radio', { name: `Select ${providerName}` }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDelete(page, `Delete identity provider ${providerName}?`);
    await expectFlash(page, `Identity provider ${providerName} deleted.`);
  }
  await page.getByText('No identity providers', { exact: true }).waitFor();
}

async function chooseFunction(page) {
  await page.getByRole('button', { name: /Lambda function/ }).click();
  await page.getByRole('option', { name: new RegExp(names.lambdaFunction) }).click();
}

async function lambdaTriggers(page) {
  log('Extensions (empty)');
  await openPage(
    page,
    poolPage('authentication/extensions'),
    page.getByRole('heading', { level: 1, name: /Extensions/ }),
  );
  await expectTitle(page, `Extensions | ${poolId}`);
  await page.getByText('No Lambda triggers', { exact: true }).waitFor();
  await screenshot(page, 'extensions-empty');

  log('Add a pre sign-up trigger');
  await page.getByRole('button', { name: 'Add Lambda trigger' }).last().click();
  await page.getByRole('heading', { level: 1, name: /Add Lambda trigger/ }).waitFor();
  await chooseFunction(page);
  await screenshot(page, 'add-pre-sign-up');
  await page.getByRole('button', { name: 'Add Lambda trigger', exact: true }).click();
  await expectFlash(page, 'Pre sign-up Lambda trigger added.');

  log('Add a V2 pre token generation trigger');
  await page.getByRole('button', { name: 'Add Lambda trigger' }).last().click();
  await page.getByRole('radio', { name: /^Authentication/ }).click();
  await page.getByRole('radio', { name: /Pre token generation trigger/ }).click();
  await chooseFunction(page);
  await page.getByRole('radio', { name: /^Basic features \+ access token customization$/ }).click();
  await screenshot(page, 'add-pre-token-generation');
  await page.getByRole('button', { name: 'Add Lambda trigger', exact: true }).click();
  await expectFlash(page, 'Pre token generation Lambda trigger added.');
  await page.getByText('Basic features + access token customization', { exact: true }).waitFor();
  await page.getByRole('link', { name: names.lambdaFunction }).first().waitFor();
  await screenshot(page, 'extensions-list');

  log('Edit the pre token generation trigger to basic features');
  await page.getByRole('radio', { name: 'Select Pre token generation' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /Edit Lambda trigger/ }).waitFor();
  await page.getByRole('radio', { name: /^Basic features$/ }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Pre token generation Lambda trigger updated.');
  await page.getByText('Basic features', { exact: true }).waitFor();

  log('Add a custom email sender with a KMS key');
  await page.getByRole('button', { name: 'Add Lambda trigger' }).last().click();
  await page.getByRole('radio', { name: /^Messaging/ }).click();
  await page.getByRole('radio', { name: /Custom email sender trigger/ }).click();
  await chooseFunction(page);
  await page.getByRole('combobox', { name: 'AWS KMS key' }).fill(kmsKey.arn);
  await page.keyboard.press('Escape');
  await screenshot(page, 'add-custom-email-sender');
  await page.getByRole('button', { name: 'Add Lambda trigger', exact: true }).click();
  await expectFlash(page, 'Custom email sender Lambda trigger added.');

  log('Delete the triggers');
  for (const label of ['Pre sign-up', 'Pre token generation', 'Custom email sender']) {
    await page.getByRole('radio', { name: `Select ${label}` }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDelete(page, 'Delete Lambda trigger?');
    await expectFlash(page, `${label} Lambda trigger deleted.`);
  }
  await page.getByText('No Lambda triggers', { exact: true }).waitFor();
  await screenshot(page, 'extensions-after-delete');
}

async function cleanUp() {
  const failures = [];
  if (poolId) {
    // Deleting the pool deletes its providers and triggers with it
    await cognito
      .send(new DeleteUserPoolCommand({ UserPoolId: poolId }))
      .then(() => log(`Deleted user pool ${poolId}`))
      .catch((error) => failures.push(`user pool: ${error.message}`));
  }
  if (kmsKey) {
    await api('POST', `/kms/keys/${kmsKey.keyId}/deletion`, { pendingWindowInDays: 7 })
      .then(() => log(`Scheduled the deletion of KMS key ${kmsKey.keyId}`))
      .catch((error) => failures.push(`KMS key: ${error.message}`));
  }
  if (createdFunction) {
    await api('DELETE', `/lambda/functions/${encodeURIComponent(createdFunction.functionName)}`)
      .then(() => log(`Deleted Lambda function ${createdFunction.functionName}`))
      .catch((error) => failures.push(`Lambda function: ${error.message}`));
    const roleName = createdFunction.role.split('/').pop();
    await api('DELETE', `/iam/roles/${encodeURIComponent(roleName)}`)
      .then(() => log(`Deleted IAM role ${roleName}`))
      .catch((error) => failures.push(`IAM role: ${error.message}`));
  }
  if (failures.length > 0) throw new Error(failures.join('; '));
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await createPool();
  await createLambdaFunction();
  await createKmsKey();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await providersList(page);
    await addProviders(page);
    await editProviders(page);
    await deleteProviders(page);
    await lambdaTriggers(page);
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
  console.error(`[cognito-providers smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
