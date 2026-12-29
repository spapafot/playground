// Browser smoke test for the Cognito authentication area: every edit page of Authentication
// methods (email, SMS with a new IAM role, password policy, passkey), Sign-in (choice-based
// sign-in, MFA, device tracking, account recovery, ACR), Sign-up (attribute verification, custom
// attributes, self-service sign-up) and Message templates (verification, invitation, MFA). Each
// save is checked on its page, and at the end the API confirms that no save undid another.
// Needs the API, the web dev server and the emulator running. It creates one user pool with the
// SDK and deletes it, and the IAM role the SMS page creates, at the end.
// Usage: node scripts/smoke/cognito-authentication.mjs [screenshot directory]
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
import {
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { expectTitle } from './lib/expect-title.mjs';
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

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'cognito-authentication');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const poolName = `lc-cog-auth-smoke-${suffix}`;
const smsRoleName = `lc-cog-auth-smoke-sms-${suffix}`;
const EXTERNAL_ID = `lc-cog-auth-smoke-${suffix}`;
const ORIGINATION_IDENTITY = '+12065550100';

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let poolId = '';
let isRoleCreated = false;

function log(message) {
  console.log(`[cognito-authentication smoke] ${message}`);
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

function emulatorClientConfig() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return {
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
  };
}

const clientConfig = emulatorClientConfig();
const cognito = new CognitoIdentityProviderClient(clientConfig);
const iam = new IAMClient(clientConfig);

async function apiJson(apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.json();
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

function poolPage(section) {
  return `${BASE_URL}/cognito/user-pools/${poolId}/${section}`;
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
      'authentication/authentication-methods/edit/sms',
      'authentication/sign-in/edit/mfa',
      'authentication/sign-up/custom-attributes/create',
      'branding/message-templates/edit/verification-message',
    ]) {
      await page.goto(poolPage(section));
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectText(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

/** Opens a section page, then the edit page behind one of its Edit buttons. */
async function openEditPage(page, section, sectionHeading, editLabel, editHeading) {
  await openPage(
    page,
    poolPage(section),
    page.getByRole('heading', { level: 1, name: sectionHeading }),
  );
  await page.getByRole('button', { name: editLabel, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: editHeading, exact: true }).waitFor();
  await expectTitle(page, `${editHeading} | ${poolName} | Cognito`);
}

async function saveAndExpect(page, label, flash) {
  await screenshot(page, label);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(page, flash);
}

async function authenticationMethods(page) {
  const section = 'authentication/authentication-methods';
  const heading = /Authentication methods/;

  log('Edit email');
  await openEditPage(page, section, heading, 'Edit email', 'Edit email');
  // Since emulator release 1.0.1111 Amazon SES email needs a verified SES identity that allows
  // Cognito to send, which Playground cannot create, so the smoke saves Cognito email instead
  await page.getByRole('radio', { name: /Send email with Cognito/ }).check();
  await page
    .getByRole('textbox', { name: 'REPLY-TO email address - optional' })
    .fill('help@example.com');
  await saveAndExpect(page, 'edit-email', `Email configuration for user pool ${poolName} updated.`);
  await expectText(page, 'Send email with Cognito');
  await expectText(page, 'help@example.com');

  log('Edit SMS configuration with a new IAM role');
  await openEditPage(page, section, heading, 'Edit SMS configuration', 'Edit SMS configuration');
  await page.getByRole('radio', { name: /Create a new IAM role/ }).check();
  await page.getByRole('textbox', { name: 'IAM role name' }).fill(smsRoleName);
  await page.getByRole('textbox', { name: 'External ID' }).fill(EXTERNAL_ID);
  await saveAndExpect(page, 'edit-sms', `SMS configuration for user pool ${poolName} updated.`);
  isRoleCreated = true;
  await expectText(page, `role/${smsRoleName}`);

  log('Send SMS messages with End User Messaging');
  await openEditPage(page, section, heading, 'Edit SMS configuration', 'Edit SMS configuration');
  await page.getByRole('radio', { name: /AWS End User Messaging SMS/ }).check();
  await page.getByRole('textbox', { name: /Origination identity/ }).fill(ORIGINATION_IDENTITY);
  await saveAndExpect(
    page,
    'edit-sms-eums',
    `SMS configuration for user pool ${poolName} updated.`,
  );
  await expectText(page, ORIGINATION_IDENTITY);

  log('Edit password policy');
  await openEditPage(page, section, heading, 'Edit password policy', 'Edit password policy');
  await page.getByRole('spinbutton', { name: 'Password minimum length' }).fill('10');
  await page.getByRole('checkbox', { name: /Prevent use of previous passwords/ }).check();
  await page.getByRole('spinbutton', { name: 'Number of previous passwords to prevent' }).fill('3');
  await saveAndExpect(page, 'edit-password', `Password policy for user pool ${poolName} updated.`);
  await expectText(page, '10 character(s)');
  await expectText(page, 'Prevent reuse of 3 previous passwords');

  log('Edit passkey');
  await openEditPage(page, section, heading, 'Edit passkey', 'Edit passkey');
  await page.getByRole('radio', { name: /Required/ }).check();
  await page.getByRole('textbox', { name: 'Relying party ID' }).fill('example.com');
  await saveAndExpect(page, 'edit-passkey', `Passkey settings for user pool ${poolName} updated.`);
  await expectText(page, 'example.com');
  await screenshot(page, 'authentication-methods');
}

async function signIn(page) {
  const section = 'authentication/sign-in';
  const heading = /Sign-in/;

  log('Edit options for choice-based sign-in');
  await openEditPage(
    page,
    section,
    heading,
    'Edit options for choice-based sign-in',
    'Edit options for choice-based sign-in',
  );
  for (const factor of [
    'Email message one-time password',
    'SMS message one-time password',
    'Passkey',
  ]) {
    await page.getByRole('checkbox', { name: new RegExp(`^${factor}`) }).check();
  }
  await saveAndExpect(
    page,
    'edit-choice-based-sign-in',
    `Choice-based sign-in for user pool ${poolName} updated.`,
  );
  await expectText(page, 'Active');

  log('Edit multi-factor authentication');
  await openEditPage(
    page,
    section,
    heading,
    'Edit multi-factor authentication',
    'Edit multi-factor authentication',
  );
  await page.getByRole('radio', { name: /Optional MFA/ }).check();
  await page.getByRole('checkbox', { name: /Authenticator apps/ }).check();
  await saveAndExpect(
    page,
    'edit-mfa',
    `Multi-factor authentication for user pool ${poolName} updated.`,
  );
  await expectText(page, 'Optional MFA');

  log('Edit device tracking');
  await openEditPage(page, section, heading, 'Edit device tracking', 'Edit device tracking');
  await page.getByRole('radio', { name: /User opt-in/ }).check();
  await saveAndExpect(
    page,
    'edit-device-tracking',
    `Device tracking for user pool ${poolName} updated.`,
  );
  await expectText(page, 'User opt-in');

  log('Edit session tracking');
  await openEditPage(page, section, heading, 'Edit session tracking', 'Edit session tracking');
  await page.getByRole('checkbox', { name: /Track the sessions of users/ }).check();
  await page.getByRole('spinbutton', { name: /^Maximum active token sessions/ }).fill('5');
  await saveAndExpect(
    page,
    'edit-session-tracking',
    `Session tracking for user pool ${poolName} updated.`,
  );
  await expectText(page, 'Maximum active token sessions per user');

  log('Edit user account recovery');
  await openEditPage(
    page,
    section,
    heading,
    'Edit user account recovery',
    'Edit user account recovery',
  );
  await page.getByRole('radio', { name: 'SMS only' }).check();
  await saveAndExpect(
    page,
    'edit-account-recovery',
    `User account recovery for user pool ${poolName} updated.`,
  );
  await expectText(page, 'SMS only');

  log('Edit ACR configuration');
  await openEditPage(page, section, heading, 'Edit ACR configuration', 'Edit ACR configuration');
  await page.getByRole('textbox', { name: 'Level 1' }).fill('urn:lc-cog-auth:loa:1');
  await saveAndExpect(page, 'edit-acr', `ACR configuration for user pool ${poolName} updated.`);
  await expectText(page, 'urn:lc-cog-auth:loa:1');
  await screenshot(page, 'sign-in');
}

async function signUp(page) {
  const section = 'authentication/sign-up';
  const heading = /Sign-up/;

  log('Edit attribute verification');
  const editLabel = 'Edit attribute verification and user account confirmation';
  await openEditPage(page, section, heading, editLabel, editLabel);
  await page
    .getByRole('radio', {
      name: 'Send SMS message if phone number is available, otherwise send email message',
    })
    .check();
  await page.getByRole('checkbox', { name: /Keep original attribute value active/ }).check();
  await page.getByRole('checkbox', { name: /^Email address/ }).check();
  await saveAndExpect(
    page,
    'edit-attribute-verification',
    `Attribute verification for user pool ${poolName} updated.`,
  );
  await expectText(page, 'Send SMS message if phone number is available');

  log('Add custom attributes');
  await openPage(page, poolPage(section), page.getByRole('heading', { level: 1, name: heading }));
  await page.getByRole('button', { name: 'Add custom attributes' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Add custom attributes' }).waitFor();
  await page.getByRole('textbox', { name: 'Name of attribute 1' }).fill('smoke');
  await page.getByRole('spinbutton', { name: 'Max of attribute 1' }).fill('32');
  await saveAndExpect(
    page,
    'add-custom-attributes',
    `Custom attributes added to user pool ${poolName}.`,
  );
  await page.getByRole('cell', { name: 'custom:smoke' }).waitFor();

  log('Edit self-service sign-up');
  await openEditPage(
    page,
    section,
    heading,
    'Edit self-service sign-up',
    'Edit self-service sign-up',
  );
  await page.getByRole('checkbox', { name: /Enable self-registration/ }).uncheck();
  await saveAndExpect(
    page,
    'edit-self-registration',
    `Self-service sign-up for user pool ${poolName} updated.`,
  );
  await screenshot(page, 'sign-up');
}

async function editTemplate(page, rowName, editHeading) {
  await openPage(
    page,
    poolPage('branding/message-templates'),
    page.getByRole('heading', { level: 1, name: 'Message templates' }),
  );
  await page.getByRole('radio', { name: `Select ${rowName}` }).check();
  await page.getByRole('button', { name: 'Edit Message templates' }).click();
  await page.getByRole('heading', { level: 1, name: editHeading }).waitFor();
}

async function messageTemplates(page) {
  log('Edit verification message');
  await editTemplate(page, 'Verification message', 'Edit verification message');
  await page.getByRole('radio', { name: /Link/ }).check();
  await saveAndExpect(
    page,
    'edit-verification-message',
    `Verification message for user pool ${poolName} updated.`,
  );

  log('Edit invitation message');
  await editTemplate(page, 'Invitation message', 'Edit invitation message');
  await page.getByRole('textbox', { name: 'Email subject' }).fill('Welcome to the smoke test');
  await saveAndExpect(
    page,
    'edit-invitation-message',
    `Invitation message for user pool ${poolName} updated.`,
  );

  log('Edit MFA message');
  await editTemplate(page, 'MFA message', 'Edit MFA message');
  await page.getByRole('textbox', { name: 'SMS message' }).fill('Smoke sign-in code {####}');
  await saveAndExpect(page, 'edit-mfa-message', `MFA message for user pool ${poolName} updated.`);
}

function expectEqual(label, actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    problems.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

/** Every section saved one after the other must still hold its value. */
async function checkSavedSettings() {
  log('Checking that no save undid another');
  const { userPool } = await apiJson(`/cognito/user-pools/${poolId}`);
  const { mfaConfig } = await apiJson(`/cognito/user-pools/${poolId}/mfa-config`);
  expectEqual(
    'email reply-to',
    userPool.emailConfiguration.replyToEmailAddress,
    'help@example.com',
  );
  expectEqual('SMS external ID', userPool.smsConfiguration?.externalId, EXTERNAL_ID);
  expectEqual(
    'SMS origination identity',
    userPool.smsConfiguration?.originationIdentity,
    ORIGINATION_IDENTITY,
  );
  expectEqual('password length', userPool.passwordPolicy.minimumLength, 10);
  expectEqual('password history', userPool.passwordPolicy.passwordHistorySize, 3);
  expectEqual('sign-in factors', userPool.allowedFirstAuthFactors, [
    'PASSWORD',
    'EMAIL_OTP',
    'SMS_OTP',
    'WEB_AUTHN',
  ]);
  expectEqual('MFA', mfaConfig.mfaConfiguration, 'OPTIONAL');
  expectEqual('authenticator apps', mfaConfig.authenticatorAppsEnabled, true);
  expectEqual('passkey', mfaConfig.webAuthn, {
    relyingPartyId: 'example.com',
    userVerification: 'required',
  });
  expectEqual(
    'device tracking',
    userPool.deviceConfiguration?.deviceOnlyRememberedOnUserPrompt,
    true,
  );
  expectEqual('account recovery', userPool.accountRecovery, [
    { name: 'verified_phone_number', priority: 1 },
  ]);
  expectEqual('ACR', userPool.acrConfiguration, { 1: 'urn:lc-cog-auth:loa:1' });
  expectEqual('verified attributes', [...userPool.autoVerifiedAttributes].sort(), [
    'email',
    'phone_number',
  ]);
  expectEqual('kept attributes', userPool.attributesRequireVerificationBeforeUpdate, ['email']);
  expectEqual('self-registration', userPool.allowAdminCreateUserOnly, true);
  expectEqual(
    'verification type',
    userPool.verificationMessageTemplate.defaultEmailOption,
    'CONFIRM_WITH_LINK',
  );
  expectEqual(
    'invitation subject',
    userPool.inviteMessageTemplate.emailSubject,
    'Welcome to the smoke test',
  );
  expectEqual('MFA message', userPool.smsAuthenticationMessage, 'Smoke sign-in code {####}');
  const custom = userPool.schemaAttributes.find((attribute) => attribute.name === 'custom:smoke');
  expectEqual('custom attribute', custom?.maximum, '32');
}

async function createPool() {
  const { UserPool } = await cognito.send(
    new CreateUserPoolCommand({
      PoolName: poolName,
      UsernameAttributes: ['email'],
      AutoVerifiedAttributes: ['email'],
    }),
  );
  poolId = UserPool?.Id ?? '';
  if (!poolId) throw new Error('CreateUserPool returned no pool ID.');
  log(`Created user pool ${poolId}`);
}

async function cleanUp() {
  if (poolId) {
    await cognito.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
    log(`Deleted user pool ${poolId}`);
  }
  if (isRoleCreated) {
    const { PolicyNames } = await iam.send(new ListRolePoliciesCommand({ RoleName: smsRoleName }));
    for (const policyName of PolicyNames ?? []) {
      await iam.send(
        new DeleteRolePolicyCommand({ RoleName: smsRoleName, PolicyName: policyName }),
      );
    }
    await iam.send(new DeleteRoleCommand({ RoleName: smsRoleName }));
    log(`Deleted IAM role ${smsRoleName}`);
  }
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
    await authenticationMethods(page);
    await signIn(page);
    await signUp(page);
    await messageTemplates(page);
    await checkSavedSettings();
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
  console.error(`[cognito-authentication smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
