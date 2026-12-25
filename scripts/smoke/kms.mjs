// Browser smoke test for the KMS pages. Needs the API, the web dev server and the emulator.
// It creates a key in the create key wizard, then drives the key page: the default key policy
// view and the policy edit, the description, the cryptographic configuration, tags, key rotation
// (with an on-demand rotation), aliases, grants, disable and enable, and schedule key deletion.
// It creates a signing key (public key tab) and a key with imported key material (import, new
// key material and rotation). Then it opens the customer managed list and an AWS managed key.
// KMS cannot delete a key at once: the test keys stay listed as Pending deletion for 7 days, or
// until the emulator restarts. Their aliases are deleted.
// Usage: node scripts/smoke/kms.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const ROTATION_TIMEOUT_MS = 15_000;
const SETTLE_MS = 1500;
const MIN_DELETION_WINDOW_DAYS = 7;
const SYMMETRIC_KEY_MATERIAL_BYTES = 32;
// Grants name principals by ARN; KMS does not check that they exist
const GRANTEE_ARN = 'arn:aws:iam::000000000000:role/lc-kms-smoke-grantee';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'kms');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const alias = `lc-kms-smoke-${suffix}`;
const secondAlias = `${alias}/second`;
const signingAlias = `${alias}-signing`;
const importedAlias = `${alias}-imported`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let keyId = null;
const createdKeyIds = [];

function log(message) {
  console.log(`[kms smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return response.status === 204 || !response.ok ? null : response.json();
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
    for (const warmUpPath of ['/kms/keys', '/kms/defaultKeys', '/kms/keys/create']) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}

function keyPagePath(tab) {
  return `${BASE_URL}/kms/keys/${keyId}${tab ? `?tab=${tab}` : ''}`;
}

async function chooseKeyAction(page, action) {
  await page.getByRole('button', { name: 'Key actions' }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

async function createKeyInWizard(page) {
  await openPage(
    page,
    `${BASE_URL}/kms/keys/create`,
    page.getByRole('heading', { level: 1, name: 'Configure key' }),
  );
  await page.getByText('Symmetric', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Advanced options' }).click();
  await page.getByText('Single-Region key').waitFor();
  await screenshot(page, 'create-step1');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await page.getByRole('textbox', { name: 'Alias' }).fill(alias);
  await page.getByPlaceholder('Description of the key').fill('Playground smoke test');
  await page.getByRole('button', { name: 'Add tag' }).click();
  await page.getByPlaceholder('Enter key').fill('team');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'create-step2');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await page.getByRole('heading', { name: /Key administrators/ }).waitFor();
  await page
    .getByRole('checkbox', { name: 'Allow key administrators to delete this key.' })
    .waitFor();
  await screenshot(page, 'create-step3');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { name: /Key users/ }).waitFor();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page
    .getByLabel('Key policy', { exact: true })
    .getByText(/key-consolepolicy-3/)
    .waitFor();
  await screenshot(page, 'create-step5');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByText('Changing the key administrators or key users').waitFor();
  await screenshot(page, 'create-step5-edit');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await page.getByRole('heading', { name: 'Alias and description' }).waitFor();
  await page.getByText(alias, { exact: true }).waitFor();
  await screenshot(page, 'create-review');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expectFlash(page, `Your AWS KMS key was created with alias ${alias}`);
  await page.waitForURL(/\/kms\/keys\/[0-9a-f-]{36}$/);
  keyId = new URL(page.url()).pathname.split('/').at(-1);
  createdKeyIds.push(keyId);
  log(`Created key ${keyId}`);
}

/** Step 1 is filled by the caller; this names the key and finishes from the review. */
async function finishWizard(page, keyAlias) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('textbox', { name: 'Alias' }).fill(keyAlias);
  await page.getByRole('button', { name: 'Skip to Review' }).click();
  await page.getByRole('heading', { name: 'Key configuration' }).waitFor();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expectFlash(page, `Your AWS KMS key was created with alias ${keyAlias}`);
  await page.waitForURL(/\/kms\/keys\/[0-9a-f-]{36}/);
  const createdId = new URL(page.url()).pathname.split('/').at(-1);
  createdKeyIds.push(createdId);
  return createdId;
}

async function checkSigningKey(page) {
  await openPage(
    page,
    `${BASE_URL}/kms/keys/create`,
    page.getByRole('heading', { level: 1, name: 'Configure key' }),
  );
  await page.getByText('Asymmetric', { exact: true }).click();
  await page.getByText('Sign and verify', { exact: true }).click();
  await page.getByRole('radio', { name: 'ECC_NIST_P256' }).check();
  await screenshot(page, 'create-signing-key');
  const signingKeyId = await finishWizard(page, signingAlias);

  await page.getByRole('tab', { name: 'Public key' }).click();
  await page.getByText(/BEGIN PUBLIC KEY/).waitFor();
  await screenshot(page, 'public-key');
  if ((await page.getByRole('tab', { name: 'Key rotation' }).count()) > 0) {
    problems.push('A signing key shows a Key rotation tab');
  }
  await page.getByRole('tab', { name: 'Cryptographic configuration' }).click();
  await page.getByText('Signing Algorithms').waitFor();
  await page.getByText('ECDSA_SHA_256').waitFor();
  log(`Signing key ${signingKeyId} and its public key work`);
}

async function checkImportedKey(page) {
  await openPage(
    page,
    `${BASE_URL}/kms/keys/create`,
    page.getByRole('heading', { level: 1, name: 'Configure key' }),
  );
  await page.getByRole('button', { name: 'Advanced options' }).click();
  await page.getByText('External (Import Key material)').click();
  await page.getByRole('checkbox', { name: /I understand the security/ }).check();
  await screenshot(page, 'create-imported-key');
  const importedKeyId = await finishWizard(page, importedAlias);
  await page.getByText('This key cannot be used until you import its key material.').waitFor();

  const importMaterial = async (isNew) => {
    await page.getByRole('button', { name: 'Import key material' }).click();
    const dialog = page.getByRole('dialog', { name: 'Import key material' });
    if (isNew) await dialog.getByText('New key material', { exact: true }).click();
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'PlaintextKeyMaterial.bin',
      mimeType: 'application/octet-stream',
      buffer: randomBytes(SYMMETRIC_KEY_MATERIAL_BYTES),
    });
    await dialog.getByRole('button', { name: 'Import key material' }).click();
  };
  await importMaterial(false);
  await expectFlash(page, `Imported the key material of ${importedKeyId}.`);
  await page.getByRole('cell', { name: 'Current' }).waitFor();

  await importMaterial(true);
  await expectFlash(page, 'Imported new key material. Rotate the key to make it current.');
  await page.getByRole('cell', { name: 'Pending rotation' }).waitFor();
  await screenshot(page, 'key-material');
  await page.getByRole('button', { name: 'Rotate now' }).click();
  await page
    .getByRole('dialog', { name: 'Rotate key material now' })
    .getByRole('button', { name: 'Rotate now' })
    .click();
  // The emulator makes the new key material current about a second later
  await page
    .getByRole('cell', { name: 'Pending rotation' })
    .waitFor({ state: 'detached', timeout: ROTATION_TIMEOUT_MS });
  await screenshot(page, 'key-material-rotated');
  log(`Imported key ${importedKeyId}: import, new key material and rotation work`);
}

async function replaceEditorText(dialog, text) {
  const editor = dialog.locator('.ace_editor').first();
  await editor.waitFor({ timeout: STEP_TIMEOUT_MS });
  await editor.locator('.ace_content').click();
  await dialog.page().keyboard.press('Control+A');
  await dialog.page().keyboard.insertText(text);
}

async function checkPolicyAndConfiguration(page) {
  await openPage(page, keyPagePath(), page.getByRole('heading', { name: 'General configuration' }));
  await page.getByText(alias, { exact: true }).first().waitFor();
  await page.getByText('No record since key creation').waitFor();
  // The policy the wizard wrote opens in the default view
  await page.getByRole('button', { name: 'Switch to policy view' }).click();
  await page
    .getByLabel('Key policy', { exact: true })
    .getByText(/Enable IAM User Permissions/)
    .waitFor();
  await screenshot(page, 'key-policy');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const policyDialog = page.getByRole('dialog', { name: 'Edit key policy' });
  const { policy } = await api('GET', `/kms/keys/${keyId}/policy`);
  // A save without a change sends nothing, so the policy gets another ID
  await replaceEditorText(policyDialog, JSON.stringify({ ...JSON.parse(policy), Id: 'smoke' }));
  await policyDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Updated the key policy of ${keyId}.`);

  await page.getByRole('button', { name: 'Switch to default view' }).click();
  await page.getByRole('table', { name: 'Key administrators' }).waitFor();
  await page
    .getByRole('checkbox', { name: 'Allow key administrators to delete this key.' })
    .waitFor({ state: 'detached' });
  await screenshot(page, 'key-policy-default-view');

  await page.getByRole('button', { name: 'Edit description' }).click();
  const descriptionDialog = page.getByRole('dialog', { name: 'Edit description' });
  await descriptionDialog.getByRole('textbox').fill('Playground smoke test, edited');
  await descriptionDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Updated the description of ${keyId}.`);
  await page.getByText('Playground smoke test, edited').waitFor();

  await page.getByRole('tab', { name: 'Cryptographic configuration' }).click();
  await page.getByText('Key Spec').waitFor();
  await page.getByText('SYMMETRIC_DEFAULT').waitFor();
  await screenshot(page, 'cryptographic-configuration');
  log('Key policy and cryptographic configuration work');
}

async function checkTags(page) {
  await openPage(page, keyPagePath('tags'), page.getByRole('cell', { name: 'smoke' }));
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const tagsDialog = page.getByRole('dialog', { name: 'Edit tags' });
  await tagsDialog.getByRole('button', { name: 'Add tag' }).click();
  await tagsDialog.getByPlaceholder('Enter key').last().fill('env');
  await tagsDialog.getByPlaceholder('Enter value').last().fill('dev');
  await tagsDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Updated the tags of ${keyId}.`);
  await page.getByRole('cell', { name: 'dev' }).waitFor();
  await screenshot(page, 'tags');
  log('Tags work');
}

async function checkRotation(page) {
  await openPage(page, keyPagePath('keyRotation'), page.getByText('Automatic key rotation'));
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const rotationDialog = page.getByRole('dialog', { name: 'Edit automatic key rotation' });
  await rotationDialog.getByRole('checkbox', { name: 'Automatically rotate this KMS key' }).check();
  await rotationDialog.getByRole('textbox', { name: 'Rotation period (in days)' }).fill('180');
  await rotationDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Updated the automatic key rotation of ${keyId}.`);
  await page.getByText('180 days').waitFor();

  await page.getByRole('button', { name: 'Rotate now' }).click();
  await page
    .getByRole('dialog', { name: 'Rotate key material now' })
    .getByRole('button', { name: 'Rotate now' })
    .click();
  await expectFlash(page, `Started rotating the key material of ${keyId}.`);
  // The emulator lists an on-demand rotation about a second later; the tab polls until then
  await page.getByRole('cell', { name: 'On-demand' }).waitFor({ timeout: ROTATION_TIMEOUT_MS });
  await screenshot(page, 'key-rotation');
  log('Automatic and on-demand rotation work');
}

async function checkAliases(page) {
  await openPage(
    page,
    keyPagePath('aliases'),
    page.getByRole('rowheader', { name: alias, exact: true }),
  );
  await page.getByRole('button', { name: 'Create alias' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Create alias' });
  await createDialog.getByRole('textbox', { name: 'Alias' }).fill(secondAlias);
  await createDialog.getByRole('button', { name: 'Create alias' }).click();
  await expectFlash(page, `Created the alias ${secondAlias}.`);
  await page.getByRole('rowheader', { name: secondAlias, exact: true }).waitFor();
  await screenshot(page, 'aliases');

  await page.getByRole('radio', { name: `Select ${secondAlias}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog', { name: `Delete alias ${secondAlias}?` })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expectFlash(page, `Deleted the alias ${secondAlias}.`);
  await page
    .getByRole('rowheader', { name: secondAlias, exact: true })
    .waitFor({ state: 'detached' });
  log('Create alias and delete alias work');
}

async function checkGrants(page) {
  await openPage(page, keyPagePath('grants'), page.getByText('This key has no grants.'));
  await page.getByRole('button', { name: 'Create grant' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create grant' });
  await dialog.getByRole('combobox', { name: 'Grantee principal' }).fill(GRANTEE_ARN);
  await dialog.getByRole('button', { name: /Operations/ }).click();
  await dialog.getByRole('option', { name: 'Decrypt' }).click();
  await dialog.getByRole('option', { name: 'Encrypt', exact: true }).click();
  await dialog.getByRole('button', { name: /Operations/ }).click();
  await dialog.getByRole('textbox', { name: 'Grant name' }).fill('lc-kms-smoke');
  await dialog.getByText('Encryption context subset', { exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Encryption context key 1' }).fill('team');
  await dialog.getByRole('textbox', { name: 'Encryption context value 1' }).fill('smoke');
  await screenshot(page, 'create-grant');
  await dialog.getByRole('button', { name: 'Create grant' }).click();
  await expectFlash(page, 'Created the grant');
  await page.getByText('Encryption context subset: team=smoke').waitFor();
  await screenshot(page, 'grants');

  await page
    .getByRole('radio', { name: /^Select / })
    .first()
    .check();
  await page.getByRole('button', { name: 'Retire', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Retire grant' })
    .getByRole('button', { name: 'Retire', exact: true })
    .click();
  await expectFlash(page, 'Retired the grant');
  await page.getByText('This key has no grants.').waitFor();
  log('Create grant and retire grant work');
}

async function checkKeyActions(page) {
  await openPage(page, keyPagePath(), page.getByRole('heading', { name: 'General configuration' }));
  await chooseKeyAction(page, 'Disable');
  const disableDialog = page.getByRole('dialog', { name: 'Disable key' });
  await disableDialog.getByRole('checkbox').check();
  await disableDialog.getByRole('button', { name: 'Disable key' }).click();
  await expectFlash(page, `Disabled ${keyId}.`);
  await page.getByText('Disabled', { exact: true }).first().waitFor();

  await chooseKeyAction(page, 'Enable');
  await expectFlash(page, `Enabled ${keyId}.`);

  await chooseKeyAction(page, 'Schedule key deletion');
  const deletionDialog = page.getByRole('dialog', { name: 'Schedule key deletion' });
  await deletionDialog
    .getByRole('textbox', { name: 'Waiting period (in days)' })
    .fill(String(MIN_DELETION_WINDOW_DAYS));
  await deletionDialog.getByRole('checkbox').check();
  await screenshot(page, 'schedule-deletion');
  await deletionDialog.getByRole('button', { name: 'Schedule deletion' }).click();
  await expectFlash(page, `Key ${keyId} is scheduled for deletion on`);
  await page.getByText('Pending deletion', { exact: true }).first().waitFor();
  await page.getByText('Scheduled deletion date').waitFor();
  await page.getByRole('tab', { name: 'Tags' }).click();
  const editTags = page.getByRole('button', { name: 'Edit', exact: true });
  if (!(await page.getByRole('button', { name: 'Edit description' }).isDisabled()))
    problems.push('Edit description stayed enabled on a key pending deletion');
  if (!(await editTags.isDisabled()))
    problems.push('Edit tags stayed enabled on a key pending deletion');
  await screenshot(page, 'pending-deletion');
  log('Disable, enable and schedule key deletion work');
}

async function checkLists(page) {
  await openPage(
    page,
    `${BASE_URL}/kms/keys`,
    page.getByRole('heading', { name: /Customer managed keys/ }),
  );
  // Earlier runs leave their keys pending deletion, so the new key may be on a later page
  const filter = page.getByRole('combobox', { name: 'Filter keys by properties or tags' });
  await filter.fill(alias);
  await filter.press('Enter');
  await page.getByRole('link', { name: alias, exact: true }).waitFor();
  const row = page.getByRole('row').filter({ hasText: alias });
  await row.getByText('Pending deletion').waitFor();
  await screenshot(page, 'customer-managed-keys');

  await openPage(
    page,
    `${BASE_URL}/kms/defaultKeys`,
    page.getByRole('heading', { name: /AWS managed keys/ }),
  );
  const awsAlias = page.getByRole('link', { name: /^aws\// }).first();
  await awsAlias.or(page.getByText('Empty Resources')).waitFor();
  await screenshot(page, 'aws-managed-keys');
  if ((await awsAlias.count()) === 0) {
    log('No AWS managed key yet (one appears after a service uses it); skipping its page');
    return;
  }
  await awsAlias.click();
  await page
    .getByText(/This AWS managed key is created, managed and used on your behalf/)
    .waitFor();
  if ((await page.getByRole('button', { name: 'Key actions' }).count()) > 0) {
    problems.push('An AWS managed key offers Key actions');
  }
  const tabCount = await page.getByRole('tab').count();
  if (tabCount !== 2) problems.push(`An AWS managed key shows ${tabCount} tabs instead of 2`);
  await screenshot(page, 'aws-managed-key');
  log('The customer managed list and the AWS managed key page work');
}

async function cleanUp() {
  for (const name of [secondAlias, alias, signingAlias, importedAlias]) {
    await api('DELETE', `/kms/aliases/${encodeURIComponent(name)}`).catch(() => {});
  }
  for (const createdId of createdKeyIds) {
    // Answers 409 when the test already scheduled the deletion
    await api('POST', `/kms/keys/${createdId}/deletion`, {
      pendingWindowInDays: MIN_DELETION_WINDOW_DAYS,
    }).catch(() => {});
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createKeyInWizard(page);
    await checkPolicyAndConfiguration(page);
    await checkTags(page);
    await checkRotation(page);
    await checkAliases(page);
    await checkGrants(page);
    await checkKeyActions(page);
    await checkSigningKey(page);
    await checkImportedKey(page);
    await checkLists(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(`[kms smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  log('All checks passed');
}

await main();
