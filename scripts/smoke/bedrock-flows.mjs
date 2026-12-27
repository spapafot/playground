// Browser smoke test for Bedrock Flows: create a flow with a new service role, choose the model of its
// prompt, add an inline code node with its connections, save over a change made elsewhere, run the flow,
// see it as JSON, publish a version, create, edit and delete an alias, duplicate and delete the flow.
// Needs the API, the web dev server and the emulator running. Everything it creates is deleted at the
// end.
// Usage: node scripts/smoke/bedrock-flows.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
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
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const BUILDER_URL = /\/bedrock\/flows\/([^/?]+)\/builder$/;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-flows');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const flowName = `lc-br-flow-smoke-${suffix}`;
const roleName = `lc-br-flow-smoke-role-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let flowId = '';
let expectedConflictPath = null;

function log(message) {
  console.log(`[bedrock-flows smoke] ${message}`);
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

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

/** The one refused save that a step provokes. */
function isExpectedConflict(response) {
  return (
    expectedConflictPath !== null &&
    response.status() === 409 &&
    response.request().method() === 'PATCH' &&
    response.url().endsWith(expectedConflictPath)
  );
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 400) return;
    if (isExpectedConflict(response)) return;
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
    await page.goto(`${BASE_URL}/bedrock/flows`);
    await page.waitForLoadState('networkidle').catch(() => {});
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function expectTitle(page, expectedPrefix) {
  const title = await page.title();
  if (!title.startsWith(expectedPrefix)) throw new Error(`Unexpected document title: ${title}`);
}

async function confirmTypedDelete(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function chooseOption(page, scope, trigger, option) {
  await scope.getByRole('button', { name: trigger }).last().click();
  await page.getByRole('option', { name: option }).click();
}

async function waitUntilPrepared(page) {
  await page.getByText('Prepared', { exact: true }).first().waitFor();
}

async function selectModel(page, provider, model) {
  await page.getByRole('button', { name: 'Select model of Prompt_1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: provider, exact: true }).click();
  await dialog
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: model, exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
}

async function createFlow(page) {
  log('Create flow with a new service role');
  await openPage(
    page,
    `${BASE_URL}/bedrock/flows`,
    page.getByRole('heading', { level: 1, name: 'Flows' }),
  );
  await expectTitle(page, 'Flows | Amazon Bedrock');
  await screenshot(page, 'flows');
  await page.getByRole('button', { name: 'Create flow' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create flow' });
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(flowName);
  await dialog.getByRole('textbox', { name: /^Description/ }).fill('Smoke test flow');
  await dialog.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await dialog.getByRole('button', { name: 'Additional Configurations' }).click();
  await screenshot(page, 'create-flow');
  await dialog.getByRole('button', { name: 'Create flow' }).click();
  await page.waitForURL(BUILDER_URL);
  flowId = BUILDER_URL.exec(new URL(page.url()).pathname)?.[1] ?? '';
}

async function buildFlow(page) {
  log('Flow builder: choose the model of the new flow and run it');
  await selectModel(page, 'Amazon', 'Nova Pro');
  await screenshot(page, 'new-flow');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Flow ${flowName} saved.`);
  await waitUntilPrepared(page);
  await page.getByRole('textbox', { name: 'Input', exact: true }).fill('cats');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page
    .getByLabel('Output of FlowOutput')
    .getByText(/No language model runs/)
    .waitFor();

  log('Add an inline code node with its connections');
  await page.getByRole('button', { name: 'Add node' }).click();
  await page.getByRole('menuitem', { name: /^Inline code/ }).click();
  const code = page.locator('.ace_editor').first();
  await code.click();
  await page.keyboard.insertText('codeInput.upper()');
  await addConnection(page, /^FlowInput\.document/, /^InlineCode_1\.codeInput/);
  await page.getByRole('button', { name: 'Add node' }).click();
  await page.getByRole('menuitem', { name: /^Flow output/ }).click();
  await addConnection(page, /^InlineCode_1\.response/, /^FlowOutput_1\.document/);
}

async function addConnection(page, source, target) {
  await page.getByRole('button', { name: 'Add connection' }).click();
  await chooseOption(page, page, /^From/, source);
  await chooseOption(page, page, /^To/, target);
}

async function saveOverChange(page) {
  log('Save over a definition that was changed elsewhere');
  const { flow } = await api(`/bedrock/flows/${flowId}`);
  const [first, ...others] = flow.definition.connections;
  await api(`/bedrock/flows/${flowId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      definition: {
        ...flow.definition,
        connections: [{ ...first, name: 'FromElsewhere' }, ...others],
      },
    }),
  });
  expectedConflictPath = `/bedrock/flows/${flowId}`;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page
    .getByLabel('Stored flow definition')
    .getByText(/FromElsewhere/)
    .waitFor();
  expectedConflictPath = null;
  await screenshot(page, 'changed-elsewhere');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByLabel('Stored flow definition').waitFor({ state: 'hidden' });
}

async function runFlow(page) {
  log('Run the flow with its trace, then see it as JSON');
  await waitUntilPrepared(page);
  const run = page.getByRole('button', { name: 'Run', exact: true });
  await run.click();
  await page.getByLabel('Output of FlowOutput_1').getByText('CATS').waitFor();
  await page.getByRole('button', { name: 'Show trace' }).click();
  await page.getByRole('button', { name: 'Trace of InlineCode_1' }).click();
  await page.getByLabel('Input codeInput').getByText('cats').waitFor();
  await screenshot(page, 'flow-builder');
  await page.getByRole('button', { name: 'JSON' }).click();
  await page.locator('.ace_editor').first().waitFor();
  await page.waitForTimeout(SETTLE_MS);
  await screenshot(page, 'flow-json');
  await page.getByRole('button', { name: 'Save and exit' }).click();
  await page.getByRole('heading', { level: 2, name: 'Flow details' }).waitFor();
}

async function manageVersionsAndAliases(page) {
  log('Publish a version; create, edit and delete an alias');
  await page.getByRole('button', { name: 'Publish version' }).click();
  await expectFlash(page, `Version 1 of ${flowName} published.`);
  await page.getByRole('button', { name: 'Create alias' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Create alias' });
  await createDialog.getByRole('textbox', { name: 'Name', exact: true }).fill('prod');
  await screenshot(page, 'create-alias');
  await createDialog.getByRole('button', { name: 'Create alias' }).click();
  await expectFlash(page, 'Alias prod created for version 2.');
  await page.getByRole('radio', { name: 'Select prod' }).check();
  await page.getByRole('button', { name: 'Edit alias' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit alias' });
  await chooseOption(page, editDialog, /^Version/, 'Version 1');
  await editDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Alias prod updated.');
  await screenshot(page, 'flow-details');
  await page.getByRole('radio', { name: 'Select prod' }).check();
  await page.getByRole('button', { name: 'Delete alias' }).click();
  await confirmTypedDelete(page, 'Delete alias?');
  await expectFlash(page, 'Alias prod deleted.');

  await page.getByRole('link', { name: 'Version 1' }).click();
  await page.getByRole('heading', { level: 1, name: 'Version 1' }).waitFor();
  await page.getByRole('table', { name: 'Nodes' }).getByText('InlineCode_1').waitFor();
  await screenshot(page, 'version-details');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, 'Delete version?');
  await expectFlash(page, `Version 1 of ${flowName} deleted.`);
}

async function duplicateAndDelete(page) {
  log('Duplicate the flow and delete both');
  await page.goto(`${BASE_URL}/bedrock/flows`);
  await page.getByRole('radio', { name: `Select ${flowName}`, exact: true }).check();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Duplicate flow' });
  const copyName = await dialog.getByRole('textbox', { name: 'Name' }).inputValue();
  await dialog.getByRole('button', { name: 'Duplicate' }).click();
  await expectFlash(page, `Flow ${flowName} duplicated as ${copyName}.`);
  for (const name of [copyName, flowName]) {
    await page.getByRole('radio', { name: `Select ${name}`, exact: true }).check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmTypedDelete(page, 'Delete flow?');
    await expectFlash(page, `Flow ${name} deleted.`);
  }
}

async function cleanUp() {
  const { flows } = await api('/bedrock/flows');
  for (const flow of flows.filter(({ name }) => name.startsWith(flowName))) {
    await api(`/bedrock/flows/${flow.id}`, { method: 'DELETE' });
    log(`Cleaned up flow ${flow.id}`);
  }
  if (flowId) await api(`/iam/roles/${roleName}`, { method: 'DELETE' });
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
    await createFlow(page);
    await buildFlow(page);
    await saveOverChange(page);
    await runFlow(page);
    await manageVersionsAndAliases(page);
    await duplicateAndDelete(page);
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
  console.error(`[bedrock-flows smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
