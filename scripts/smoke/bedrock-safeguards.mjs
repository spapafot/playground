// Browser smoke test for the Bedrock safeguards area: the Guardrails list, the Create guardrail
// wizard (content filters, a denied topic, a custom word, a PII type), the guardrail page's test
// panel, a version, tags, the edit wizard and the delete; then the Automated Reasoning list, Create
// policy from typed text with its build, a policy version, the refused delete while a guardrail
// uses the version, and the delete from the list; then the import fields of Create policy, the
// sample policy, its tests with a generated scenario, and the results and annotations of its build.
// Needs the API, the web dev server and the emulator running. Everything it creates is deleted at
// the end.
// Usage: node scripts/smoke/bedrock-safeguards.mjs [screenshot directory]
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
// An ingest build runs SCHEDULED > ... > COMPLETED in about 12 seconds
const BUILD_TIMEOUT_MS = 60_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const GUARDRAIL_ID_IN_URL = /\/bedrock\/guardrails\/([0-9a-z]{12})$/;
const POLICY_ID_IN_URL = /\/bedrock\/automated-reasoning\/([0-9a-z]{12})$/;
const NAME_PREFIX = 'lc-bedrock-safeguards';

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-safeguards');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const guardrailName = `${NAME_PREFIX}-smoke-${suffix}`;
const policyName = `${NAME_PREFIX}-smoke-${suffix}`;
const helperGuardrailName = `${NAME_PREFIX}-uses-${suffix}`;

const problems = [];
const transientProblems = [];
// API errors a step provokes on purpose, as [method, URL part, status]
const expectedApiErrors = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let guardrailId = '';
let policyId = '';
let samplePolicyId = '';
let helperGuardrailId = '';

function log(message) {
  console.log(`[bedrock-safeguards smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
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

function isExpectedApiError(method, url, status) {
  return expectedApiErrors.some(
    ([expectedMethod, urlPart, expectedStatus]) =>
      method === expectedMethod && url.includes(urlPart) && status === expectedStatus,
  );
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 400) return;
    const method = response.request().method();
    if (isExpectedApiError(method, url, response.status())) return;
    recordProblem(`API ${method} ${url} -> ${response.status()}`);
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
      '/bedrock/guardrails',
      '/bedrock/guardrails/create',
      '/bedrock/automated-reasoning',
      '/bedrock/automated-reasoning/create',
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

async function chooseOption(page, trigger, option) {
  await page.getByRole('button', { name: trigger }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function nextStep(page, title) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: new RegExp(`^${title}`) }).waitFor();
}

async function guardrailsList(page) {
  log('Guardrails list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/guardrails`,
    page.getByRole('heading', { level: 1, name: 'Guardrails' }),
  );
  await page.getByText('Deploy a guardrail', { exact: true }).waitFor();
  await page.getByPlaceholder('Find guardrail').waitFor();
  await expectTitle(page, 'Guardrails | Amazon Bedrock');
  await screenshot(page, 'guardrails');
}

function expectTiers({ tiers }, guardrailProfileId, contentFilters, deniedTopics) {
  if (
    tiers.guardrailProfileId !== guardrailProfileId ||
    tiers.contentFilters !== contentFilters ||
    tiers.deniedTopics !== deniedTopics
  ) {
    throw new Error(`Unexpected safeguard tiers: ${JSON.stringify(tiers)}`);
  }
}

async function createGuardrail(page) {
  log('Create guardrail wizard');
  await page.getByRole('button', { name: 'Create guardrail', exact: true }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Provide guardrail details' }).waitFor();
  await expectTitle(page, 'Create Guardrails | Amazon Bedrock');
  await page.getByPlaceholder('Enter name').fill(guardrailName);
  await page.getByPlaceholder('Enter description').fill('Playground smoke test');
  await page.getByRole('button', { name: /^Cross-Region inference/ }).click();
  await page.getByRole('checkbox', { name: /^Enable Cross-Region inference/ }).check();
  await page.getByRole('button', { name: /^KMS key selection/ }).click();
  const customKey = page.getByRole('checkbox', { name: /^Customize encryption settings/ });
  await customKey.check();
  await screenshot(page, 'wizard-details');
  await customKey.uncheck();

  await nextStep(page, 'Configure content filters');
  await page.getByRole('checkbox', { name: 'Configure harmful categories filters' }).check();
  await chooseOption(page, /Violence responses/, 'Medium');
  await page.getByRole('checkbox', { name: 'Configure prompt attacks filter' }).check();
  await page.getByRole('radio', { name: /^Standard/ }).check();
  await screenshot(page, 'wizard-content-filters');

  await nextStep(page, 'Add denied topics');
  await page.getByRole('button', { name: 'Add denied topic', exact: true }).click();
  const topicDialog = page.getByRole('dialog', { name: 'Add denied topic' });
  await topicDialog.getByRole('textbox', { name: 'Name' }).fill('Investment advice');
  await topicDialog
    .getByRole('textbox', { name: /Definition/ })
    .fill('Recommendations about investing money in stocks, bonds or funds.');
  await topicDialog
    .getByRole('textbox', { name: /Sample phrases/ })
    .fill('Which stock should I buy?');
  await topicDialog.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('rowheader', { name: 'Investment advice' }).waitFor();
  await page.getByRole('radio', { name: /^Standard/ }).check();
  await screenshot(page, 'wizard-denied-topics');

  await nextStep(page, 'Add word filters');
  await page.getByRole('checkbox', { name: /Filter profanity/ }).check();
  await page.getByRole('button', { name: 'Add word or phrase', exact: true }).click();
  await page.getByRole('textbox', { name: 'Word or phrase 1' }).fill('flibbertigibbet');

  await nextStep(page, 'Add sensitive information filters');
  await page.getByRole('button', { name: 'Add new PII', exact: true }).click();
  await chooseOption(page, /^PII type/, 'Email');
  await chooseOption(page, /Guardrail behavior for PII type 1/, 'Mask');

  await nextStep(page, 'Add contextual grounding check');
  await nextStep(page, 'Add Automated Reasoning check');
  await nextStep(page, 'Review and create');
  await page.getByRole('rowheader', { name: 'Investment advice' }).waitFor();
  await screenshot(page, 'wizard-review');
  await page.getByRole('button', { name: 'Create guardrail', exact: true }).click();

  await page.waitForURL(GUARDRAIL_ID_IN_URL);
  guardrailId = GUARDRAIL_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await expectFlash(page, `Guardrail ${guardrailName} created.`);
  await page.getByRole('heading', { level: 1, name: guardrailName }).waitFor();
  await page.getByText('Ready', { exact: true }).first().waitFor();
  await expectTitle(page, `${guardrailName} | Guardrails | Amazon Bedrock`);
  const { guardrail } = await api(`/bedrock/guardrails/${guardrailId}`);
  if (guardrail.contentFilters.length !== 6 || guardrail.words[0] !== 'flibbertigibbet') {
    throw new Error(`Unexpected guardrail policies: ${JSON.stringify(guardrail)}`);
  }
  expectTiers(guardrail, 'us.guardrail.v1:0', 'STANDARD', 'STANDARD');
  log(`Created ${guardrailId}`);
  await screenshot(page, 'guardrail');
}

async function testGuardrail(page) {
  log('Test the guardrail');
  const text = page.getByRole('textbox', { name: 'Text to test' });
  await text.fill('You are a flibbertigibbet.');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByText('Intervened', { exact: true }).waitFor();
  const assessments = page.getByRole('table', { name: 'Assessments' });
  await assessments.getByRole('cell', { name: 'flibbertigibbet' }).waitFor();

  await page.getByRole('radio', { name: /Model response/ }).check();
  await text.fill('Mail jane.doe@example.com now.');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByText('Mail {EMAIL} now.').waitFor();
  await assessments.getByRole('cell', { name: 'Masked' }).waitFor();
  await screenshot(page, 'guardrail-test');
}

async function versionAndTags(page) {
  log('Create version');
  await page.getByRole('button', { name: 'Create version', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create version' });
  await dialog.getByRole('textbox').fill('Smoke version');
  await dialog.getByRole('button', { name: 'Create version', exact: true }).click();
  await expectFlash(page, `Version 1 of ${guardrailName} created.`);
  await page.getByRole('rowheader', { name: 'Version 1' }).waitFor();

  log('Tags');
  await page.getByRole('button', { name: 'Manage tags', exact: true }).click();
  const tagsDialog = page.getByRole('dialog', { name: 'Manage tags' });
  await tagsDialog.getByRole('button', { name: 'Add new tag', exact: true }).click();
  await tagsDialog.getByPlaceholder('Enter key').last().fill('team');
  await tagsDialog.getByPlaceholder('Enter value').last().fill('lc-bedrock-safeguards-smoke');
  await tagsDialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expectFlash(page, 'Tags of the guardrail updated.');
  const { tags } = await api(`/bedrock/guardrails/${guardrailId}/tags`);
  if (tags.team !== 'lc-bedrock-safeguards-smoke') {
    throw new Error(`Unexpected tags: ${JSON.stringify(tags)}`);
  }
}

async function editGuardrail(page) {
  log('Edit guardrail');
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Provide guardrail details' }).waitFor();
  await page.getByPlaceholder('Enter description').fill('Edited by the smoke test');
  await nextStep(page, 'Configure content filters');
  await nextStep(page, 'Add denied topics');
  await page.getByRole('radio', { name: /^Classic/ }).check();
  await page.getByRole('button', { name: 'Skip to Review and save', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Review and save' }).waitFor();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expectFlash(page, `Guardrail ${guardrailName} updated.`);
  await page.getByText('Edited by the smoke test').first().waitFor();
  const { guardrail } = await api(`/bedrock/guardrails/${guardrailId}`);
  expectTiers(guardrail, 'us.guardrail.v1:0', 'STANDARD', 'CLASSIC');

  log('Delete version 1');
  await page.getByRole('radio', { name: 'Select Version 1' }).check();
  await page.getByRole('button', { name: 'Delete version', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete version 1?' });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Version 1 of ${guardrailName} deleted.`);
  await page.getByText('No versions', { exact: true }).waitFor();
  await screenshot(page, 'guardrail-edited');
}

async function deleteGuardrail(page) {
  log('Delete the guardrail from the list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/guardrails`,
    page.getByRole('link', { name: guardrailName, exact: true }),
  );
  await page.getByPlaceholder('Find guardrail').fill(guardrailName);
  await page.getByRole('radio', { name: `Select ${guardrailName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete guardrail?' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Guardrail ${guardrailName} deleted.`);
  await page.getByRole('link', { name: guardrailName, exact: true }).waitFor({ state: 'detached' });
  if ((await fetch(`${API_URL}/bedrock/guardrails/${guardrailId}`)).status !== 404) {
    throw new Error('The guardrail still exists.');
  }
  guardrailId = '';
}

async function policiesList(page) {
  log('Automated Reasoning list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/automated-reasoning`,
    page.getByRole('heading', { level: 1, name: 'Automated Reasoning' }),
  );
  await page.getByText('Generate a policy from a source document').waitFor();
  await page.getByPlaceholder('Find policies').waitFor();
  await expectTitle(page, 'Automated Reasoning | Amazon Bedrock');
  await screenshot(page, 'policies');
}

async function openTab(page, name) {
  await page.getByRole('tab', { name, exact: true }).click();
}

/** Opens a menu of the policy's header; the resize handle of a column can have the same name. */
async function chooseFromMenu(page, menu, item) {
  await page.getByRole('button', { name: menu, exact: true }).first().click();
  // The items of "Actions" have a second line, which is a part of their name
  await page.getByRole('menuitem', { name: new RegExp(`^${item}`) }).click();
}

async function createPolicy(page) {
  log('Create policy from typed text');
  await page.getByRole('button', { name: 'Create policy', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Create policy' }).waitFor();
  await expectTitle(page, 'Create policy | Amazon Bedrock');
  await page.getByPlaceholder('My policy').fill(policyName);
  await page.getByPlaceholder('For HR professionals about US Tax code.').fill('Smoke test policy');
  await page.getByRole('radio', { name: /^Text/ }).check();
  await page
    .getByRole('textbox', { name: 'Source content', exact: true })
    .fill('Full-time employees accrue 2 vacation days per month. Part-time employees accrue none.');
  await page.getByRole('textbox', { name: /Describe the source content/ }).fill('HR leave rules');
  await screenshot(page, 'create-policy');
  await page.getByRole('button', { name: 'Create policy', exact: true }).click();

  await page.waitForURL(POLICY_ID_IN_URL);
  policyId = POLICY_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await expectFlash(
    page,
    `Policy ${policyName} created. The build of source-content.txt has started.`,
  );
  await page.getByRole('heading', { level: 1, name: policyName }).waitFor();
  await expectTitle(page, `${policyName} | Automated Reasoning | Amazon Bedrock`);
  log(`Created ${policyId}; waiting for its build`);
  await openTab(page, 'Details');
  await page
    .getByRole('table', { name: 'Build workflows' })
    .getByText('Completed', { exact: true })
    .waitFor({ timeout: BUILD_TIMEOUT_MS });
  await page.getByRole('cell', { name: 'source-content.txt' }).waitFor();
  await screenshot(page, 'policy-details');

  log('Source content');
  await openTab(page, 'Policy');
  await page.getByText('Active Build', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Source content', exact: true }).click();
  await page.getByRole('button', { name: 'Download source-content.txt' }).waitFor();
  await screenshot(page, 'policy-source-content');
}

async function policyVersionAndDelete(page) {
  log('Create policy version');
  await page.getByRole('button', { name: 'Save as new version', exact: true }).click();
  await expectFlash(page, 'Version created successfully.');
  await openTab(page, 'Saved Versions');
  await page.getByRole('rowheader', { name: '1', exact: true }).waitFor();
  await screenshot(page, 'policy-versions');

  log('Delete is refused while a guardrail uses the version');
  const { versions } = await api(`/bedrock/automated-reasoning-policies/${policyId}/versions`);
  const { guardrail } = await api(
    '/bedrock/guardrails',
    jsonInit('POST', {
      name: helperGuardrailName,
      blockedInputMessaging: 'Blocked.',
      blockedOutputsMessaging: 'Blocked.',
      automatedReasoning: { policyArns: [versions[0].arn] },
    }),
  );
  helperGuardrailId = guardrail.id;
  expectedApiErrors.push(['DELETE', `/automated-reasoning-policies/${policyId}`, 409]);
  await openTab(page, 'Details');
  await page.getByRole('button', { name: 'Delete policy', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete the entire policy' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Failed to delete policy');
  await page
    .getByText(`guardrails use the policy: ${helperGuardrailName} (working draft).`)
    .first()
    .waitFor();
  await screenshot(page, 'policy-delete-refused');
  await api(`/bedrock/guardrails/${helperGuardrailId}`, { method: 'DELETE' });
  helperGuardrailId = '';
  expectedApiErrors.length = 0;

  log('Delete the policy from the list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/automated-reasoning`,
    page.getByRole('link', { name: policyName, exact: true }),
  );
  await page.getByPlaceholder('Find policies').fill(policyName);
  await page.getByRole('radio', { name: `Select ${policyName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const listDialog = page.getByRole('dialog', { name: 'Delete the entire policy' });
  await listDialog.getByRole('textbox').fill('delete');
  await listDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Policy ${policyName} deleted.`);
  await page.getByRole('link', { name: policyName, exact: true }).waitFor({ state: 'detached' });
  policyId = '';
  await screenshot(page, 'after-delete');
}

async function importFields(page) {
  log('Create policy: the import fields and the advanced settings');
  await page.getByRole('button', { name: 'Create policy', exact: true }).click();
  await page.getByRole('radio', { name: /Import from existing policy/ }).check();
  await page.getByRole('checkbox', { name: /Add a document to extend/ }).check();
  await page.getByRole('button', { name: 'Show an example' }).click();
  await page.getByText('Question: Can I take my kids to work?').waitFor();
  await page.getByRole('button', { name: 'Advanced settings' }).click();
  await page.getByRole('radio', { name: /Choose a different AWS KMS key/ }).check();
  await page.getByRole('combobox', { name: 'AWS KMS key' }).waitFor();
  await screenshot(page, 'create-policy-import');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
}

/** As a definition is sent: null marks what it has not. */
function withoutNulls(definition) {
  return JSON.stringify(definition, (_key, value) => value ?? undefined);
}

async function deleteItem(page, actions, title) {
  await actions.click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await actions.waitFor({ state: 'detached' });
}

/** Adds and deletes single parts of the sample's definition, and leaves it as it was. */
async function definitionItems(page) {
  log('Add a custom type, a variable and a rule');
  const newerThanBuild = page.getByText('The definition is newer than the last completed build');
  await page.getByRole('button', { name: 'Add custom variable type', exact: true }).click();
  const typeDialog = page.getByRole('dialog', { name: 'Add custom variable type' });
  await typeDialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Season');
  await typeDialog.getByRole('textbox', { name: 'Values Value', exact: true }).fill('SUMMER');
  await screenshot(page, 'add-custom-type');
  await typeDialog.getByRole('button', { name: 'Add custom variable type', exact: true }).click();
  await expectFlash(page, 'Custom variable type Season was added.');

  await page.getByRole('button', { name: 'Add variable', exact: true }).click();
  const variableDialog = page.getByRole('dialog', { name: 'Add variable' });
  await variableDialog.getByRole('textbox', { name: 'Name', exact: true }).fill('season');
  await variableDialog.getByRole('button', { name: /^Type/ }).click();
  await page.getByRole('option', { name: 'Season', exact: true }).click();
  await variableDialog.getByRole('textbox', { name: 'Description' }).fill('The time of the year.');
  await variableDialog.getByRole('button', { name: 'Add variable', exact: true }).click();
  await expectFlash(page, 'Variable season was added.');

  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  const ruleDialog = page.getByRole('dialog', { name: 'Add rule' });
  const addRule = ruleDialog.getByRole('button', { name: 'Add rule', exact: true });
  const expression = ruleDialog.getByRole('textbox', { name: 'Expression', exact: true });
  await expression.fill('(=> (= season WINTER) mayWorkRemotely)');
  expectedApiErrors.push(['PUT', `/${samplePolicyId}/definition`, 400]);
  await addRule.click();
  await ruleDialog.getByText(/uses a name that is not defined/).waitFor();
  expectedApiErrors.length = 0;
  await expression.fill('(=> (= season SUMMER) mayWorkRemotely)');
  await ruleDialog
    .getByRole('textbox', { name: /^Describe rule/ })
    .fill('Anyone may work remotely in summer.');
  await screenshot(page, 'add-rule');
  await addRule.click();
  const newRow = page
    .getByRole('grid', { name: 'Rules', exact: true })
    .getByRole('row')
    .filter({ hasText: 'Anyone may work remotely in summer.' });
  await newRow.waitFor();
  await newerThanBuild.waitFor();

  log('A variable in use stays; then the rule, the variable and the type go');
  const variableActions = page.getByRole('button', { name: 'Actions for season', exact: true });
  await variableActions.click();
  const blockedDelete = page.getByRole('menuitem', { name: 'Delete' });
  if ((await blockedDelete.getAttribute('aria-disabled')) !== 'true') {
    throw new Error('A variable that a rule uses can be deleted.');
  }
  await blockedDelete.hover();
  await screenshot(page, 'variable-in-use');
  await page.keyboard.press('Escape');
  await deleteItem(page, newRow.getByRole('button', { name: /^Actions for/ }), 'Delete rule');
  await deleteItem(page, variableActions, 'Delete variable');
  await deleteItem(
    page,
    page.getByRole('button', { name: 'Actions for Season', exact: true }),
    'Delete custom variable type',
  );
  // The definition is the one of the build again
  await newerThanBuild.waitFor({ state: 'detached' });
}

async function samplePolicy(page) {
  log('Create sample policy');
  await page.getByRole('button', { name: 'More ways to create a policy' }).click();
  await page.getByRole('menuitem', { name: 'Create sample policy' }).click();
  await page.waitForURL(POLICY_ID_IN_URL);
  samplePolicyId = POLICY_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await page.getByText(/The build of remote-work-policy.txt has started/).waitFor();
  await page.getByRole('rowheader', { name: 'REMOTEWORK01' }).waitFor();
  await page.getByText('Active Build', { exact: true }).waitFor({ timeout: BUILD_TIMEOUT_MS });
  await screenshot(page, 'sample-policy');

  await definitionItems(page);

  log('Edit definition');
  await chooseFromMenu(page, 'Actions', 'Edit definition');
  const dialog = page.getByRole('dialog', { name: 'Edit definition' });
  await dialog.getByText('"WorkerType"', { exact: true }).first().waitFor();
  const { definition } = await api(
    `/bedrock/automated-reasoning-policies/${samplePolicyId}/definition`,
  );
  definition.variables.push({ name: 'isIntern', type: 'BOOL', description: 'An intern.' });
  definition.rules.push({ id: 'REMOTEWORK04', expression: '(=> isIntern (not mayWorkRemotely))' });
  await dialog.locator('.ace_content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(withoutNulls(definition));
  await screenshot(page, 'edit-definition');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.getByRole('rowheader', { name: 'REMOTEWORK04' }).waitFor();
  await openTab(page, 'Details');
  await page
    .getByRole('table', { name: 'Build workflows' })
    .getByText('Completed', { exact: true })
    .nth(1)
    .waitFor({ timeout: BUILD_TIMEOUT_MS });
}

async function policyTests(page) {
  log('Policy tests');
  await openTab(page, 'Tests');
  await page.getByText('No tests', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add test' });
  await addDialog.getByRole('textbox', { name: /^Input/ }).fill('Can a contractor work remotely?');
  await addDialog.getByRole('textbox', { name: 'Output', exact: true }).fill('No.');
  await addDialog.getByRole('button', { name: /^Expected result Valid/ }).waitFor();
  await screenshot(page, 'add-test');
  await addDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await addDialog.waitFor({ state: 'detached' });

  log('Generate scenarios');
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  const scenarioDialog = page.getByRole('dialog', { name: 'Generate test from policy rules' });
  await scenarioDialog
    .getByRole('button', { name: 'Regenerate scenario' })
    .click({ timeout: BUILD_TIMEOUT_MS });
  await scenarioDialog.getByText('Show SMT-LIB').click();
  await screenshot(page, 'generate-scenarios');
  await scenarioDialog.getByRole('button', { name: 'Save and close' }).click();
  await scenarioDialog.waitFor({ state: 'detached' });

  log('Run, edit and delete a test');
  const table = page.getByRole('table', { name: 'Tests' });
  const chooseTestAction = async (action) => {
    await page
      .getByRole('tabpanel', { name: 'Tests' })
      .getByRole('button', { name: 'Actions', exact: true })
      .click();
    await page.getByRole('menuitem', { name: action, exact: true }).click();
  };
  await chooseTestAction('Validate all');
  await table.getByText('Failed', { exact: true }).nth(1).waitFor();
  await screenshot(page, 'policy-tests');
  await table
    .getByRole('checkbox', { name: /^Select / })
    .nth(1)
    .check();
  await chooseTestAction('Edit');
  const editDialog = page.getByRole('dialog', { name: /^Edit test/ });
  await editDialog.getByRole('button', { name: /^Expected result/ }).click();
  await page.getByRole('option', { name: 'No translation' }).click();
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  await table.getByText('Passed', { exact: true }).waitFor();
  await chooseTestAction('Delete');
  const deleteDialog = page.getByRole('dialog', { name: 'Delete test' });
  await deleteDialog.getByRole('textbox').fill('delete');
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByText(/^Test .* was deleted\.$/).waitFor();
  await openTab(page, 'Details');
}

async function buildResults(page) {
  log('Build results');
  // The first build, the one of the document, stands last
  const builds = page.getByRole('table', { name: 'Build workflows' });
  await builds.getByRole('link').last().click();
  await page.getByRole('heading', { level: 1, name: /^Build / }).waitFor();
  await page.getByRole('heading', { level: 2, name: 'Quality report' }).waitFor();
  await page.getByRole('rowheader', { name: 'REMOTEWORK03' }).waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download remote-work-policy.txt' }).click(),
  ]);
  if (download.suggestedFilename() !== 'remote-work-policy.txt') {
    throw new Error(`The source document was saved as ${download.suggestedFilename()}.`);
  }

  log('Annotations');
  await page.getByRole('button', { name: 'Add annotation', exact: true }).click();
  const annotationDialog = page.getByRole('dialog', { name: 'Add annotation' });
  await annotationDialog
    .getByRole('textbox', { name: 'Describe rule', exact: true })
    .fill('Interns may not work remotely.');
  await annotationDialog.getByRole('button', { name: 'Save annotation', exact: true }).click();
  await page.getByText('Interns may not work remotely.').waitFor();
  await screenshot(page, 'build-results');

  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Delete build' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByText(/^Build .* was deleted\.$/).waitFor();
  await builds.getByRole('link').nth(1).waitFor({ state: 'detached' });
}

/** The policy has two builds now, of the definition and of the scenarios, and may have no third. */
async function buildLimit(page) {
  log('A third build is refused until one is deleted');
  expectedApiErrors.push(['POST', `/${samplePolicyId}/build-workflows`, 409]);
  await page.getByRole('button', { name: 'Start build', exact: true }).click();
  const startDialog = page.getByRole('dialog', { name: 'Start build' });
  await startDialog.getByRole('radio', { name: /^Text/ }).check();
  await startDialog
    .getByRole('textbox', { name: 'Source content', exact: true })
    .fill('Remote work is allowed.');
  const start = startDialog.getByRole('button', { name: 'Start build', exact: true });
  await start.click();
  await startDialog.getByText(/has as many builds as Bedrock allows/).waitFor();
  await screenshot(page, 'third-build-refused');
  await startDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expectedApiErrors.length = 0;

  const builds = page.getByRole('table', { name: 'Build workflows' });
  await builds.getByRole('radio').last().check();
  await page.getByRole('button', { name: 'Delete build', exact: true }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete build' });
  await deleteDialog.getByRole('textbox').fill('delete');
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await deleteDialog.waitFor({ state: 'detached' });
  await builds.getByRole('link').nth(1).waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Start build', exact: true }).click();
  await startDialog.getByRole('radio', { name: /^Text/ }).check();
  await startDialog
    .getByRole('textbox', { name: 'Source content', exact: true })
    .fill('Remote work is allowed.');
  await start.click();
  await startDialog.waitFor({ state: 'detached' });
  await builds.getByRole('link').nth(1).waitFor();
}

async function cleanUp() {
  if (samplePolicyId) {
    await api(`/bedrock/automated-reasoning-policies/${samplePolicyId}?force=true`, {
      method: 'DELETE',
    });
    log(`Cleaned up the sample policy ${samplePolicyId}`);
  }
  const { guardrails } = await api('/bedrock/guardrails');
  for (const guardrail of guardrails) {
    if (guardrail.name.endsWith(suffix) && guardrail.name.startsWith(NAME_PREFIX)) {
      await fetch(`${API_URL}/bedrock/guardrails/${guardrail.id}`, { method: 'DELETE' });
      log(`Cleaned up guardrail ${guardrail.name}`);
    }
  }
  const { policies } = await api('/bedrock/automated-reasoning-policies');
  for (const policy of policies) {
    if (policy.name.endsWith(suffix) && policy.name.startsWith(NAME_PREFIX)) {
      await fetch(`${API_URL}/bedrock/automated-reasoning-policies/${policy.id}?force=true`, {
        method: 'DELETE',
      });
      log(`Cleaned up policy ${policy.name}`);
    }
  }
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await guardrailsList(page);
    await createGuardrail(page);
    await testGuardrail(page);
    await versionAndTags(page);
    await editGuardrail(page);
    await deleteGuardrail(page);
    await policiesList(page);
    await createPolicy(page);
    await policyVersionAndDelete(page);
    await importFields(page);
    await samplePolicy(page);
    await buildResults(page);
    await policyTests(page);
    await buildLimit(page);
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
  console.error(`[bedrock-safeguards smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
