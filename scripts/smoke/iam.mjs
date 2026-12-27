// Browser smoke test for the IAM screens. Needs the API (8787), the web dev server (5173) and
// the emulator running. Usage: node scripts/smoke/iam.mjs [screenshot directory]
import { Buffer } from 'node:buffer';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const ACCOUNT_ID = '000000000000';
const STEP_TIMEOUT_MS = 20_000;
const EDITOR_SETTLE_MS = 600;
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'iam');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const policyName = `lc-iam-smoke-policy-${suffix}`;
const roleName = `lc-iam-smoke-role-${suffix}`;
const groupName = `lc-iam-smoke-group-${suffix}`;
const userName = `lc-iam-smoke-user-${suffix}`;
const accountAlias = `lc-iam-smoke-${suffix}`;
const samlProviderName = `lc-iam-smoke-saml-${suffix}`;
const oidcHost = `lc-iam-smoke-oidc-${suffix}.example.com`;
const samlProviderArn = `arn:aws:iam::${ACCOUNT_ID}:saml-provider/${samlProviderName}`;
const oidcProviderArn = `arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${oidcHost}`;
const webIdentityRoleName = `lc-iam-smoke-web-${suffix}`;
const sharedRoleName = `lc-iam-smoke-shared-${suffix}`;
const instanceRoleName = `lc-iam-smoke-ec2-${suffix}`;
const analyzerName = `lc-iam-smoke-aa-${suffix}`;
const EXTERNAL_ACCOUNT_ID = '111122223333';
// IAM refuses SAML metadata under 1000 characters, so the certificate is padded
const samlMetadata =
  '<?xml version="1.0" encoding="UTF-8"?><md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="https://idp.example.com/smoke">' +
  '<md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">' +
  '<md:KeyDescriptor use="signing"><ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:X509Data><ds:X509Certificate>' +
  'MIIC'.padEnd(1200, 'A') +
  '</ds:X509Certificate></ds:X509Data></ds:KeyInfo></md:KeyDescriptor>' +
  '<md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.example.com/sso"/>' +
  '</md:IDPSSODescriptor></md:EntityDescriptor>';
const policyArn = `arn:aws:iam::${ACCOUNT_ID}:policy/${policyName}`;
const policyDocument = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 'logs:*', Resource: '*' }],
});
const eventsTrustPolicy = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'events.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});

const TOTP_STEP_MS = 30_000;
const TOTP_DIGITS = 6;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SSH_KEY_BITS = 2048;
const signingCertificate = readFileSync(
  new URL(
    '../../apps/api/src/services/iam/user-credentials/fixtures/test-certificate.pem',
    import.meta.url,
  ),
  'utf8',
);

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
  console.log(`[iam smoke] ${message}`);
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

function watchForProblems(page) {
  watchConsole(page, recordProblem);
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
 * Loads every IAM route once, plus the lazy code editor, so that any dependency re-bundling
 * happens before the measured run. Errors here are ignored: detail pages get made-up names.
 */
async function warmUp(page) {
  const missing = 'lc-iam-warm-up-missing';
  const missingPolicy = encodeURIComponent(`arn:aws:iam::${ACCOUNT_ID}:policy/${missing}`);
  const warmUpPaths = [
    '/iam/dashboard',
    '/iam/roles',
    `/iam/roles/${missing}`,
    `/iam/roles/${missing}/trust-policy`,
    `/iam/roles/${missing}/attach`,
    '/iam/policies',
    `/iam/policies/${missingPolicy}`,
    `/iam/policies/${missingPolicy}/edit`,
    '/iam/users',
    '/iam/users/create',
    `/iam/users/${missing}`,
    `/iam/users/${missing}/access-key`,
    `/iam/users/${missing}/groups`,
    '/iam/groups',
    '/iam/groups/create',
    `/iam/groups/${missing}`,
    `/iam/groups/${missing}/users`,
    '/iam/roles/create',
    '/iam/policies/create',
  ];

  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
    await page.locator('.ace_editor').first().waitFor();
  } catch (error) {
    log(`Warm-up step skipped: ${error instanceof Error ? error.message.split('\n')[0] : error}`);
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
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

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

async function clickNext(page) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
}

async function showDashboard(page) {
  log('Dashboard');
  await openPage(
    page,
    `${BASE_URL}/iam`,
    page.getByRole('heading', { level: 1, name: /IAM Dashboard/ }),
  );
  await page.getByRole('link', { name: /^Roles \(\d+\)$/ }).waitFor();
  await expectTitle(page, 'Dashboard | IAM');
  await screenshot(page, 'dashboard');
}

async function editAccountAlias(page) {
  log('Dashboard: create and delete the account alias');
  await openPage(
    page,
    `${BASE_URL}/iam/dashboard`,
    page.getByRole('button', { name: 'Create account alias' }),
  );
  await page.getByRole('button', { name: 'Create account alias' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /Preferred alias/ }).fill(accountAlias);
  await dialog.getByRole('button', { name: 'Create alias' }).click();
  await expectFlash(page, `Account alias ${accountAlias} saved.`);
  await screenshot(page, 'dashboard-alias');
  await page.getByRole('button', { name: 'Delete account alias' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Account alias ${accountAlias} deleted.`);
}

async function editAccountSettings(page) {
  log('Account settings: custom password policy, then back to the IAM default');
  await openPage(
    page,
    `${BASE_URL}/iam/account-settings`,
    page.getByText('This AWS account uses the following default password policy:'),
  );
  await expectTitle(page, 'Account settings | IAM');
  await page.getByRole('button', { name: 'Edit password policy' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit password policy' }).waitFor();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByRole('spinbutton', { name: /Password minimum length/ }).fill('12');
  await page.getByRole('checkbox', { name: /Require at least one number/ }).check();
  await page.getByRole('checkbox', { name: /Turn on password expiration/ }).check();
  await screenshot(page, 'edit-password-policy');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Password policy updated.');
  await page.getByText('Minimum password length is 12 characters').waitFor();
  await page.getByText('Password expires in 90 day(s)').waitFor();
  await screenshot(page, 'account-settings');
  await page.getByRole('button', { name: 'Edit password policy' }).click();
  await page.getByRole('radio', { name: /IAM default/ }).check();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('This AWS account uses the following default password policy:').waitFor();

  log('Account settings: global endpoint session tokens');
  for (const label of [
    'Valid in all AWS Regions',
    'Valid only in AWS Regions enabled by default',
  ]) {
    await page.getByRole('button', { name: 'Edit global endpoint' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: new RegExp(`^${label}`) }).check();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expectFlash(page, 'Global endpoint session tokens updated.');
    await page.getByText(label, { exact: true }).waitFor();
  }
}

async function addIdentityProviders(page) {
  log(`Identity providers: add SAML provider ${samlProviderName}`);
  await openPage(
    page,
    `${BASE_URL}/iam/identity-providers`,
    page.getByRole('heading', { level: 1, name: /Identity providers/ }),
  );
  await expectTitle(page, 'Identity providers | IAM');
  await page.getByRole('button', { name: 'Add provider' }).first().click();
  await page.getByRole('textbox', { name: /Provider name/ }).fill(samlProviderName);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'metadata.xml',
    mimeType: 'text/xml',
    buffer: Buffer.from(samlMetadata),
  });
  await screenshot(page, 'add-saml-provider');
  await page.getByRole('button', { name: 'Add provider' }).click();
  await expectFlash(page, `Identity provider ${samlProviderName} added.`);
  await page.getByRole('heading', { level: 1, name: samlProviderName }).waitFor();

  log('SAML provider: add a private key, then require encrypted assertions');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  await page.getByRole('button', { name: 'Add private key' }).click();
  await page
    .getByRole('dialog')
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'key.pem',
      mimeType: 'application/x-pem-file',
      buffer: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })),
    });
  await page.getByRole('dialog').getByRole('button', { name: 'Add private key' }).click();
  await expectFlash(page, 'Private key added.');
  await page.getByRole('button', { name: 'Edit assertion encryption' }).click();
  await page
    .getByRole('dialog')
    .getByRole('radio', { name: /^Required/ })
    .check();
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Assertion encryption updated.');
  await screenshot(page, 'saml-provider');

  log(`Identity providers: add OpenID Connect provider ${oidcHost}`);
  await openPage(
    page,
    `${BASE_URL}/iam/identity-providers/create`,
    page.getByRole('heading', { level: 1, name: 'Add an Identity provider' }),
  );
  await page.getByRole('radio', { name: /OpenID Connect/ }).check();
  await page.getByRole('textbox', { name: /Provider URL/ }).fill(`https://${oidcHost}`);
  await page.getByRole('textbox', { name: /Audience/ }).fill('smoke-app');
  await page.getByRole('button', { name: 'Add provider' }).click();
  await expectFlash(page, `Identity provider ${oidcHost} added.`);
  await page.getByRole('button', { name: 'Add audience' }).click();
  await page
    .getByRole('dialog')
    .getByRole('textbox', { name: /Audience/ })
    .fill('smoke-app-2');
  await page.getByRole('dialog').getByRole('button', { name: 'Add audience' }).click();
  await expectFlash(page, 'Audience smoke-app-2 added.');
  await page.getByRole('cell', { name: 'smoke-app-2' }).waitFor();
  await screenshot(page, 'oidc-provider');
}

async function createWebIdentityRole(page) {
  log(`Create role ${webIdentityRoleName} that trusts the OpenID Connect provider`);
  await openPage(
    page,
    `${BASE_URL}/iam/roles/create`,
    page.getByRole('radio', { name: /Web identity/ }),
  );
  await page.getByRole('radio', { name: /Web identity/ }).check();
  await page.getByRole('button', { name: /Identity provider/ }).click();
  await page.getByRole('option', { name: oidcHost }).click();
  await page.getByRole('button', { name: /Audience/ }).click();
  await page.getByRole('option', { name: 'smoke-app-2' }).click();
  await screenshot(page, 'create-role-web-identity');
  await clickNext(page);
  await clickNext(page);
  await page.getByRole('textbox', { name: 'Role name' }).fill(webIdentityRoleName);
  await page.getByText('sts:AssumeRoleWithWebIdentity').first().waitFor();
  await page.getByRole('button', { name: 'Create role', exact: true }).click();
  await expectFlash(page, `Role ${webIdentityRoleName} created.`);
}

async function deleteIdentityProviders(page) {
  log('Delete both identity providers from the list');
  for (const name of [samlProviderName, oidcHost]) {
    const radio = page.getByRole('radio', { name: `Select ${name}` });
    await openPage(page, `${BASE_URL}/iam/identity-providers`, radio);
    await radio.check();
    await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('delete');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expectFlash(page, `Identity provider ${name} was deleted.`);
  }
}

async function createPolicy(page) {
  log(`Create policy ${policyName}`);
  await openPage(
    page,
    `${BASE_URL}/iam/policies`,
    page.getByRole('heading', { level: 1, name: /Policies/ }),
  );
  await screenshot(page, 'policies-list');
  await page.getByRole('button', { name: 'Create policy' }).first().click();
  // The visual editor: the first statement, for every CloudWatch Logs action on every resource
  await page.getByRole('button', { name: /Choose a service/ }).click();
  await page.getByRole('option', { name: /^CloudWatch Logs/ }).click();
  await page.getByRole('checkbox', { name: /All CloudWatch Logs actions/ }).check();
  await page.getByRole('radio', { name: 'All', exact: true }).check();
  await screenshot(page, 'create-policy-visual-editor');
  // Typed key by key: the JSON may not lose a condition while its row is not complete
  await page.getByRole('button', { name: 'Add condition' }).click();
  await page.getByRole('textbox', { name: 'Condition key 1' }).pressSequentially('aws:username');
  await page.getByRole('textbox', { name: 'Condition value 1' }).pressSequentially('smoke');
  await page.getByRole('button', { name: 'Add condition' }).click();
  await page.getByRole('textbox', { name: 'Condition key 2' }).pressSequentially('aws:username');
  await page.getByRole('textbox', { name: 'Condition value 2' }).pressSequentially('other');
  await clickNext(page);
  await page.getByText(/^Another condition has this operator and key already/).waitFor();
  await page.getByText('Statement 1: complete or remove the rows with an error.').waitFor();
  await screenshot(page, 'create-policy-repeated-condition');
  await page.getByRole('textbox', { name: 'Condition key 2' }).fill('aws:userid');
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await page.getByText('of 6144 characters remaining').waitFor();
  await page.getByText('"aws:username"').waitFor();
  await page.getByText('"aws:userid"').waitFor();
  // The simulator step below needs the policy without conditions
  await page.getByRole('button', { name: 'Visual', exact: true }).click();
  for (const number of [2, 1]) {
    await page
      .getByRole('group')
      .filter({ has: page.getByRole('textbox', { name: `Condition key ${number}` }) })
      .getByRole('button', { name: 'Remove', exact: true })
      .last()
      .click();
  }
  await page.getByText('No conditions.').waitFor();
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await page.getByText('of 6144 characters remaining').waitFor();
  await page.getByText('"Condition"').waitFor({ state: 'detached' });
  await page.getByText('"logs:*"').waitFor();
  await screenshot(page, 'create-policy-editor');
  await clickNext(page);
  await page.getByRole('textbox', { name: 'Policy name' }).fill(policyName);
  await page.getByLabel('Description').fill('Smoke test policy');
  await page
    .getByRole('table', { name: /^Allow \(1 of \d+ services\)$/ })
    .getByText('Full access')
    .waitFor();
  await screenshot(page, 'create-policy-review');
  await page.getByRole('button', { name: 'Create policy', exact: true }).click();
  await expectFlash(page, `Policy ${policyName} created.`);
  await page.getByRole('heading', { level: 1, name: policyName }).waitFor();
  await page.getByText('Customer managed').first().waitFor();
  await expectTitle(page, `${policyName} | IAM`);
  await page
    .getByRole('table', { name: /^Allow \(1 of \d+ services\)$/ })
    .getByText('CloudWatch Logs')
    .waitFor();
  await screenshot(page, 'policy-detail');
}

async function searchIam(page) {
  log(`Search IAM for ${roleName} and open it`);
  const search = page.getByRole('combobox', { name: 'Search IAM' });
  await openPage(page, `${BASE_URL}/iam/dashboard`, search);
  await search.fill(roleName);
  const option = page.getByRole('option', { name: roleName });
  await option.waitFor();
  await screenshot(page, 'search-iam');
  await option.click();
  await page.getByRole('heading', { level: 1, name: roleName }).waitFor();
}

async function createRole(page) {
  log(`Create role ${roleName} for Lambda with the policy`);
  await openPage(
    page,
    `${BASE_URL}/iam/roles`,
    page.getByRole('heading', { level: 1, name: /Roles/ }),
  );
  await screenshot(page, 'roles-list');
  await page.getByRole('button', { name: 'Create role' }).first().click();
  await page.getByRole('button', { name: /Service or use case/ }).click();
  await page.getByRole('option', { name: 'Lambda', exact: true }).click();
  await screenshot(page, 'create-role-step-1');
  await clickNext(page);
  await page.getByRole('searchbox', { name: 'Search policies' }).fill(policyName);
  await page.getByRole('checkbox', { name: `Select ${policyName}` }).check();
  await screenshot(page, 'create-role-step-2');
  await clickNext(page);
  await page.getByRole('textbox', { name: 'Role name' }).fill(roleName);
  await page.getByText('Permissions policy summary').waitFor();
  await screenshot(page, 'create-role-step-3');
  await page.getByRole('button', { name: 'Create role', exact: true }).click();
  await expectFlash(page, `Role ${roleName} created.`);
  await page.getByRole('heading', { level: 1, name: roleName }).waitFor();
  await page.getByRole('link', { name: policyName }).waitFor();
  await screenshot(page, 'role-permissions');
}

async function downloadCredentialReport(page) {
  log('Download the credential report');
  const button = page.getByRole('button', { name: 'Download credentials report' });
  await openPage(page, `${BASE_URL}/iam/credential-report`, button);
  await expectTitle(page, 'Credential report | IAM');
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  if (!/^status_reports_.+\.csv$/.test(download.suggestedFilename())) {
    problems.push(`unexpected credential report file name ${download.suggestedFilename()}`);
  }
  await page.getByText(/^Report generated /).waitFor();
  await screenshot(page, 'credential-report');
}

async function simulateRole(page) {
  log(`Simulate ${roleName} in the Policy simulator`);
  await openPage(
    page,
    `${BASE_URL}/iam/roles/${roleName}?tab=permissions`,
    page.getByRole('link', { name: policyName }),
  );
  await page.getByRole('button', { name: 'Simulate', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Policy simulator' }).waitFor();
  await expectTitle(page, 'Policy simulator | IAM');
  await page.getByText(roleName, { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Actions' }).fill('logs:CreateLogGroup\nsqs:SendMessage');
  await page.getByRole('button', { name: 'Run simulation' }).click();
  const results = page.getByRole('table');
  await results.getByText('Allowed', { exact: true }).waitFor();
  await results.getByText('Implicitly denied', { exact: true }).waitFor();
  await results.getByText(policyName).waitFor();
  await screenshot(page, 'policy-simulator');

  log(`Role ${roleName}: Last Accessed`);
  await openPage(
    page,
    `${BASE_URL}/iam/roles/${roleName}?tab=last-accessed`,
    page.getByRole('heading', { name: /Allowed services/ }),
  );
  await page.getByText('Not accessed in the tracking period').first().waitFor();
  await page.getByRole('table').getByRole('link', { name: policyName }).first().waitFor();
  await screenshot(page, 'role-last-accessed');
}

async function editRoleSummaryAndBoundary(page) {
  log(`Role ${roleName}: edit the summary, set and remove a permissions boundary`);
  await openPage(
    page,
    `${BASE_URL}/iam/roles/${roleName}`,
    page.getByRole('heading', { level: 1, name: roleName }),
  );
  await page.getByRole('button', { name: `Edit role summary for ${roleName}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Smoke test role');
  await dialog.getByRole('button', { name: /Maximum session duration/ }).click();
  await dialog.getByRole('option', { name: '2 hours', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Role ${roleName} updated.`);
  await page.getByText('Smoke test role').waitFor();

  await page.getByRole('button', { name: /Permissions boundary/ }).click();
  await page.getByRole('button', { name: 'Set permissions boundary' }).click();
  await page
    .getByRole('heading', { level: 1, name: `Set permissions boundary for ${roleName}` })
    .waitFor();
  await page.getByRole('searchbox', { name: 'Search policies' }).fill(policyName);
  await page.getByRole('radio', { name: `Select ${policyName}` }).check();
  await screenshot(page, 'set-permissions-boundary');
  await page.getByRole('button', { name: 'Set boundary' }).click();
  await expectFlash(page, `Permissions boundary set for ${roleName}.`);
  await page.getByText('(set)').waitFor();
  await screenshot(page, 'role-permissions-boundary');
  await page.getByRole('button', { name: 'Remove boundary' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove boundary' }).click();
  await expectFlash(page, `Permissions boundary removed from ${roleName}.`);

  log(`Role ${roleName}: revoke active sessions`);
  await page.getByRole('tab', { name: 'Revoke sessions' }).click();
  await page.getByRole('button', { name: 'Revoke active sessions' }).click();
  await page
    .getByRole('dialog')
    .getByRole('checkbox', { name: /I acknowledge/ })
    .check();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke active sessions' }).click();
  await expectFlash(page, `Active sessions of ${roleName} revoked.`);
}

async function editTrustPolicy(page) {
  log('Edit the trust policy');
  await page.getByRole('tab', { name: 'Trust relationships' }).click();
  await page.getByText('lambda.amazonaws.com').first().waitFor();
  await screenshot(page, 'role-trust-relationships');
  await page.getByRole('button', { name: 'Edit trust policy' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit trust policy' }).waitFor();
  await typeIntoCodeEditor(page, eventsTrustPolicy);
  await screenshot(page, 'edit-trust-policy');
  await page.getByRole('button', { name: 'Update policy' }).click();
  await expectFlash(page, `Trust policy updated for ${roleName}.`);
  await page.getByText('events.amazonaws.com').first().waitFor();
  await page.getByRole('tab', { name: 'Tags (0)' }).click();
  await screenshot(page, 'role-tags');
}

async function createGroup(page) {
  log(`Create user group ${groupName} with the policy`);
  await openPage(
    page,
    `${BASE_URL}/iam/groups/create`,
    page.getByRole('heading', { level: 1, name: 'Create user group' }),
  );
  await page.getByLabel('User group name').fill(groupName);
  await page.getByRole('searchbox', { name: 'Search policies' }).fill(policyName);
  await page.getByRole('checkbox', { name: `Select ${policyName}` }).check();
  await screenshot(page, 'create-group');
  await page.getByRole('button', { name: 'Create user group', exact: true }).click();
  await expectFlash(page, `User group ${groupName} created.`);
  await page.getByRole('heading', { level: 1, name: groupName }).waitFor();
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await page.getByRole('link', { name: policyName }).waitFor();
  await screenshot(page, 'group-permissions');

  log(`User group ${groupName}: create an inline policy`);
  await page.getByRole('button', { name: 'Add permissions' }).click();
  await page.getByRole('menuitem', { name: 'Create inline policy' }).click();
  await page.getByRole('heading', { level: 1, name: 'Specify permissions' }).waitFor();
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await typeIntoCodeEditor(page, policyDocument);
  await clickNext(page);
  await page.getByRole('textbox', { name: 'Policy name' }).fill('smoke-inline');
  await screenshot(page, 'create-inline-policy');
  await page.getByRole('button', { name: 'Create policy', exact: true }).click();
  await expectFlash(page, 'Policy smoke-inline created.');
  await page.getByText('Customer inline').first().waitFor();

  log(`User group ${groupName}: rename it and back`);
  for (const [from, to] of [
    [groupName, `${groupName}-renamed`],
    [`${groupName}-renamed`, groupName],
  ]) {
    await page.getByRole('button', { name: `Edit group summary for ${from}` }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit user group' });
    await dialog.getByRole('textbox', { name: 'User group name' }).fill(to);
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expectFlash(page, `User group ${to} updated.`);
    await page.getByRole('heading', { level: 1, name: to, exact: true }).waitFor();
  }
}

async function createUser(page) {
  log(`Create user ${userName} in the group`);
  await openPage(
    page,
    `${BASE_URL}/iam/users`,
    page.getByRole('heading', { level: 1, name: /IAM users/ }),
  );
  await screenshot(page, 'users-list');
  await page.getByRole('button', { name: 'Create user' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Specify user details' }).waitFor();
  await page.getByRole('textbox', { name: 'User name' }).fill(userName);
  await page
    .getByRole('checkbox', { name: /Provide user access to the AWS Management Console/ })
    .check();
  await screenshot(page, 'create-user-step-1');
  await clickNext(page);
  await page.getByRole('checkbox', { name: `Select ${groupName}` }).check();
  await screenshot(page, 'create-user-step-2');
  await clickNext(page);
  await page.getByText('Permissions group').waitFor();
  await page.getByText('Autogenerated', { exact: true }).waitFor();
  await screenshot(page, 'create-user-step-3');
  await page.getByRole('button', { name: 'Create user', exact: true }).click();
  await expectFlash(page, `User ${userName} created.`);
  await page.getByRole('heading', { level: 1, name: 'Retrieve password' }).waitFor();
  await screenshot(page, 'create-user-retrieve-password');
  await page.getByRole('button', { name: 'Return to users list' }).click();
  await page.getByRole('link', { name: userName }).click();
  await page.getByRole('heading', { level: 1, name: userName }).waitFor();
  await page.getByText('Enabled').first().waitFor();
  // The group's policy reaches the user through the group
  await page.getByRole('link', { name: policyName }).waitFor();
  await screenshot(page, 'user-permissions');
}

async function createAccessKey(page) {
  log('Create an access key and retrieve its secret once');
  await page.getByRole('tab', { name: 'Security credentials' }).click();
  await page.getByText(/No access keys\./).waitFor();
  await screenshot(page, 'user-security-credentials-empty');
  await page.getByRole('button', { name: 'Create access key' }).first().click();
  await page.getByRole('radio', { name: /Command Line Interface/ }).check();
  await page.getByRole('checkbox').check();
  await screenshot(page, 'create-access-key-step-1');
  await clickNext(page);
  await page.getByLabel('Description tag value').fill('smoke test');
  await page.getByRole('button', { name: 'Create access key', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Retrieve access keys' }).waitFor();
  await page.getByText('****************').waitFor();
  await screenshot(page, 'retrieve-access-keys');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByText('smoke test').first().waitFor();
  await screenshot(page, 'user-access-key');

  log('Deactivate the access key');
  await page.getByRole('button', { name: /^Actions for [A-Z0-9]+$/ }).click();
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expectFlash(page, 'deactivated.');
  await page.getByText('Inactive').first().waitFor();
}

/** RFC 6238 code for a base32 secret, as an authenticator app shows it. */
function totp(secretKey, step) {
  let bits = '';
  for (const character of secretKey.replace(/=+$/, '')) {
    bits += BASE32_ALPHABET.indexOf(character).toString(2).padStart(5, '0');
  }
  const key = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    key.push(parseInt(bits.slice(index, index + 8), 2));
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', Buffer.from(key)).update(counter).digest();
  const offset = hash[hash.length - 1] & 0xf;
  const code = (hash.readUInt32BE(offset) & 0x7fffffff) % 10 ** TOTP_DIGITS;
  return String(code).padStart(TOTP_DIGITS, '0');
}

/** An RSA public key in the OpenSSH format CodeCommit accepts. */
function sshRsaPublicKey() {
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: SSH_KEY_BITS });
  const jwk = publicKey.export({ format: 'jwk' });
  const field = (bytes) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([length, bytes]);
  };
  const mpint = (value) => {
    const bytes = Buffer.from(value, 'base64url');
    return field(bytes[0] & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes);
  };
  const blob = Buffer.concat([field(Buffer.from('ssh-rsa')), mpint(jwk.e), mpint(jwk.n)]);
  return `ssh-rsa ${blob.toString('base64')} smoke`;
}

async function manageSecurityCredentials(page) {
  log('Security credentials: console password');
  await page.getByText('Console access').first().waitFor();
  await page.getByRole('button', { name: 'Manage console access' }).click();
  let dialog = page.getByRole('dialog', { name: 'Manage console access' });
  await dialog.getByRole('radio', { name: /Autogenerated password/ }).check();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  dialog = page.getByRole('dialog', { name: 'Console sign-in details' });
  await dialog.getByRole('button', { name: 'Show console password' }).click();
  await screenshot(page, 'console-sign-in-details');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  log('Security credentials: assign a virtual MFA device');
  await page.getByRole('button', { name: 'Assign MFA device' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Select MFA device' }).waitFor();
  await page.getByRole('textbox', { name: 'Device name' }).fill(`${userName}-app`);
  await clickNext(page);
  await page.getByRole('button', { name: 'Show secret key' }).click();
  const secretKey = (
    await page
      .getByText(/^[A-Z2-7]{16,}$/)
      .first()
      .textContent()
  ).trim();
  await page.getByRole('button', { name: 'Show QR code' }).click();
  await page.getByRole('img', { name: 'QR code of the MFA device' }).waitFor();
  await screenshot(page, 'assign-mfa-device');
  const step = Math.floor(Date.now() / TOTP_STEP_MS);
  await page.getByRole('textbox', { name: 'MFA code 1' }).fill(totp(secretKey, step - 1));
  await page.getByRole('textbox', { name: 'MFA code 2' }).fill(totp(secretKey, step));
  await page.getByRole('button', { name: 'Add MFA' }).click();
  await expectFlash(page, `MFA device ${userName}-app assigned.`);
  await page.getByRole('heading', { level: 1, name: userName }).waitFor();
  await page.getByText(`arn:aws:iam::${ACCOUNT_ID}:mfa/${userName}-app`).waitFor();

  log('Security credentials: SSH key, HTTPS Git, API key and X.509 certificate');
  await page.getByRole('button', { name: 'Upload SSH public key' }).first().click();
  dialog = page.getByRole('dialog', { name: 'Upload SSH public key' });
  await dialog.getByRole('textbox', { name: 'SSH public key' }).fill(sshRsaPublicKey());
  await dialog.getByRole('button', { name: 'Upload SSH public key' }).click();
  await expectFlash(page, /^SSH public key \w+ uploaded\.$/);

  await page.getByRole('button', { name: 'Generate credentials' }).first().click();
  dialog = page.getByRole('dialog', { name: 'Credentials generated' });
  await dialog.getByText(`${userName}-at-${ACCOUNT_ID}`).waitFor();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Generate API key' }).first().click();
  dialog = page.getByRole('dialog', { name: 'Generate API key' });
  await dialog.getByRole('button', { name: 'Generate API key' }).click();
  dialog = page.getByRole('dialog', { name: 'API key generated' });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Upload', exact: true }).first().click();
  dialog = page.getByRole('dialog', { name: 'Upload X.509 certificate' });
  await dialog.getByRole('textbox', { name: 'Certificate body' }).fill(signingCertificate);
  await dialog.getByRole('button', { name: 'Upload certificate' }).click();
  await expectFlash(page, /^X\.509 certificate \w+ uploaded\.$/);
  await page.getByText('No X.509 certificates').waitFor({ state: 'detached' });
  await screenshot(page, 'user-security-credentials');
}

async function deleteUser(page) {
  log('Delete the user from its page');
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('confirm').fill('confirm');
  await screenshot(page, 'delete-user-dialog');
  await dialog.getByRole('button', { name: 'Delete user' }).click();
  await expectFlash(page, `User ${userName} deleted.`);
  await page.getByRole('heading', { level: 1, name: /IAM users/ }).waitFor();
}

async function deleteGroup(page) {
  log('Delete the user group from the list');
  const checkbox = page.getByRole('checkbox', { name: `Select ${groupName}` });
  await openPage(page, `${BASE_URL}/iam/groups`, checkbox);
  await screenshot(page, 'groups-list');
  await checkbox.check();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(groupName).fill(groupName);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `User group ${groupName} deleted.`);
}

async function deleteRole(page) {
  log('Delete the role from its page');
  await openPage(
    page,
    `${BASE_URL}/iam/roles/${roleName}`,
    page.getByRole('heading', { level: 1, name: roleName }),
  );
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(roleName).fill(roleName);
  await screenshot(page, 'delete-role-dialog');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Role ${roleName} deleted.`);
  await page.getByRole('heading', { level: 1, name: /Roles/ }).waitFor();
}

/** A role for EC2 comes and goes with an instance profile of the same name. */
async function deleteInstanceRole(page) {
  log(`Delete ${instanceRoleName} with its instance profile`);
  const trustPolicy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Principal: { Service: 'ec2.amazonaws.com' }, Action: 'sts:AssumeRole' },
    ],
  });
  await api('POST', '/iam/roles', { roleName: instanceRoleName, trustPolicy });
  await openPage(
    page,
    `${BASE_URL}/iam/roles/${instanceRoleName}`,
    page.getByText(`:instance-profile/${instanceRoleName}`),
  );
  await screenshot(page, 'role-instance-profile');
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(instanceRoleName).fill(instanceRoleName);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Role ${instanceRoleName} deleted.`);
  const profiles = await (await api('GET', '/ec2/instances/instance-profiles')).text();
  if (profiles.includes(instanceRoleName)) {
    throw new Error(`The instance profile of ${instanceRoleName} is still there.`);
  }
}

async function deletePolicy(page) {
  log('Delete the policy from its page');
  await openPage(
    page,
    `${BASE_URL}/iam/policies/${encodeURIComponent(policyArn)}`,
    page.getByRole('heading', { level: 1, name: policyName }),
  );
  await page.getByRole('tab', { name: 'Entities attached' }).click();
  await page.getByText('No entities attached.').waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(policyName).fill(policyName);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Policy ${policyName} deleted.`);
}

async function analyzeExternalAccess(page) {
  log(`Find the external access of ${sharedRoleName} with analyzer ${analyzerName}`);
  const trustPolicy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: `arn:aws:iam::${EXTERNAL_ACCOUNT_ID}:root` },
        Action: 'sts:AssumeRole',
      },
    ],
  });
  await api('POST', '/iam/roles', { roleName: sharedRoleName, trustPolicy });
  await openPage(
    page,
    `${BASE_URL}/iam/access-analyzer/analyzers`,
    page.getByRole('heading', { level: 1, name: /Analyzers/ }),
  );
  await expectTitle(page, 'Analyzer settings | IAM');
  await page.getByRole('button', { name: 'Create analyzer' }).first().click();
  const nameInput = page.getByRole('textbox', { name: 'Name' });
  await nameInput.fill(analyzerName);
  await screenshot(page, 'create-analyzer');
  await page.getByRole('button', { name: 'Create analyzer', exact: true }).click();
  await expectFlash(page, `Analyzer ${analyzerName} created.`);
  await page.getByRole('heading', { level: 1, name: analyzerName }).waitFor();

  await page.getByRole('button', { name: 'Create archive rule' }).first().click();
  await page.getByRole('textbox', { name: /Rule name/ }).fill('smoke-trusted');
  await page.getByRole('button', { name: /Property 1/ }).click();
  await page.getByRole('option', { name: 'AWS account', exact: true }).click();
  await page.getByRole('textbox', { name: 'Value 1' }).fill(EXTERNAL_ACCOUNT_ID);
  await screenshot(page, 'create-archive-rule');
  await page.getByRole('button', { name: 'Create and archive active findings' }).click();
  await expectFlash(page, 'Archive rule smoke-trusted created.');
  await page.getByText(`AWS account equals ${EXTERNAL_ACCOUNT_ID}`).waitFor();
  await screenshot(page, 'analyzer-archive-rules');

  await page.getByRole('button', { name: 'View findings' }).click();
  await page.waitForURL(/\/iam\/access-analyzer\/findings\?/);
  await page.getByRole('heading', { level: 1, name: /Findings/ }).waitFor();
  await expectTitle(page, 'Resource analysis | IAM');
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  const findingRow = page.getByRole('row').filter({ hasText: `:role/${sharedRoleName}` });
  await findingRow.getByText('Archived', { exact: true }).waitFor();
  await screenshot(page, 'resource-analysis-archived');
  await findingRow.getByRole('link').first().click();
  await page.getByRole('heading', { level: 2, name: 'Finding details' }).waitFor();
  await page.getByRole('button', { name: 'Rescan', exact: true }).click();
  await expectFlash(page, /^The resource of finding .+ was analyzed again\.$/);
  await screenshot(page, 'finding-details');

  await openPage(
    page,
    `${BASE_URL}/iam/access-analyzer/analyzers`,
    page.getByRole('radio', { name: `Select ${analyzerName}` }),
  );
  await page.getByRole('radio', { name: `Select ${analyzerName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Analyzer ${analyzerName} was deleted.`);
  await api('DELETE', `/iam/roles/${sharedRoleName}`);
}

async function cleanUp() {
  await api('DELETE', '/iam/account-alias').catch(() => {});
  await api('DELETE', '/iam/password-policy').catch(() => {});
  await api('DELETE', `/iam/roles/${webIdentityRoleName}`).catch(() => {});
  await api('DELETE', `/iam/roles/${sharedRoleName}`).catch(() => {});
  await api('DELETE', `/iam/roles/${instanceRoleName}`).catch(() => {});
  await api('DELETE', `/iam/access-analyzer/analyzers/${analyzerName}`).catch(() => {});
  for (const arn of [samlProviderArn, oidcProviderArn]) {
    await api('DELETE', `/iam/identity-providers/${encodeURIComponent(arn)}`).catch(() => {});
  }
  await api('DELETE', `/iam/users/${userName}`).catch(() => {});
  await api('DELETE', `/iam/groups/${groupName}`).catch(() => {});
  await api('DELETE', `/iam/roles/${roleName}`).catch(() => {});
  await api('DELETE', `/iam/policies/${encodeURIComponent(policyArn)}`).catch(() => {});
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await showDashboard(page);
    await editAccountAlias(page);
    await editAccountSettings(page);
    await addIdentityProviders(page);
    await createWebIdentityRole(page);
    await deleteIdentityProviders(page);
    await createPolicy(page);
    await createRole(page);
    await searchIam(page);
    await editRoleSummaryAndBoundary(page);
    await editTrustPolicy(page);
    await simulateRole(page);
    await downloadCredentialReport(page);
    await analyzeExternalAccess(page);
    await createGroup(page);
    await createUser(page);
    await createAccessKey(page);
    await manageSecurityCredentials(page);
    await deleteUser(page);
    await deleteGroup(page);
    await deleteRole(page);
    await deleteInstanceRole(page);
    await deletePolicy(page);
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
  console.error(`[iam smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
