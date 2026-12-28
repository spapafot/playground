// Browser smoke test for Bedrock Prompt Management: create a prompt, write it in the prompt builder,
// run it, save the draft, create a version, give the draft a tool and prompt caching, edit the
// overview and the tags, delete the version and the prompt. Needs the API, the web dev server and the
// emulator running. Everything it creates is deleted at the end.
// Usage: node scripts/smoke/bedrock-prompt-management.mjs [screenshot directory]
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
const BUILDER_URL = /\/bedrock\/prompt-management\/([^/?]+)\/builder$/;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-prompt-management');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const promptName = `lc-br-prompt-smoke-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let promptId = '';

function log(message) {
  console.log(`[bedrock-prompt-management smoke] ${message}`);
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
    await page.goto(`${BASE_URL}/bedrock/prompt-management`);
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
  await dialog.getByRole('textbox').fill('confirm');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function selectModel(page, provider, model) {
  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: provider, exact: true }).click();
  await dialog
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: model, exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
}

async function createPrompt(page) {
  log('Create prompt');
  await openPage(
    page,
    `${BASE_URL}/bedrock/prompt-management`,
    page.getByRole('heading', { level: 1, name: 'Prompt Management' }),
  );
  await expectTitle(page, 'Prompt Management | Amazon Bedrock');
  await screenshot(page, 'prompts');
  await page.getByRole('button', { name: 'Create prompt' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create prompt' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill(promptName);
  await dialog.getByRole('textbox', { name: /^Description/ }).fill('Smoke test prompt');
  await dialog.getByRole('checkbox', { name: /Customize encryption settings/ }).check();
  await screenshot(page, 'create-prompt');
  await dialog.getByRole('checkbox', { name: /Customize encryption settings/ }).uncheck();
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await page.waitForURL(BUILDER_URL);
  promptId = BUILDER_URL.exec(new URL(page.url()).pathname)?.[1] ?? '';
}

async function buildPrompt(page) {
  log('Prompt builder: write, run and save');
  await page.getByText('Select a resource to test').waitFor();
  await page.getByRole('textbox', { name: 'System instructions' }).fill('Answer in {{language}}.');
  await page.getByRole('textbox', { name: 'User message' }).fill('Tell me about {{topic}}.');
  await screenshot(page, 'prompt-builder-start');
  await selectModel(page, 'Amazon', 'Nova Pro');
  await page.getByRole('spinbutton', { name: 'Temperature' }).fill('0.4');
  await page.getByRole('button', { name: 'Add stop sequence' }).click();
  await page.getByRole('textbox', { name: 'Stop sequence 1' }).fill('END');
  await page.getByRole('textbox', { name: 'Value of language' }).fill('Greek');
  await page.getByRole('textbox', { name: 'Value of topic' }).fill('cats');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page
    .getByLabel('Model response')
    .getByText(/No language model runs/)
    .waitFor();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expectFlash(page, `Draft of ${promptName} saved.`);
  await screenshot(page, 'prompt-builder');

  log('Create version from the builder');
  await page.getByRole('button', { name: 'Create version' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create version' });
  await dialog.getByRole('textbox').fill('First version');
  await dialog.getByRole('button', { name: 'Create version' }).click();
  await expectFlash(page, `Version 1 of ${promptName} created.`);
  const { prompt } = await api(`/bedrock/prompts/${promptId}`);
  if (prompt.temperature !== 0.4 || prompt.template?.variables.join() !== 'language,topic') {
    throw new Error(`Unexpected draft: ${JSON.stringify(prompt)}`);
  }
}

async function configureTools(page) {
  log('Prompt builder: a tool, prompt caching and a tool call');
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('button', { name: 'Configure tools', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Configure tools' });
  await dialog.getByRole('button', { name: 'Add tool', exact: true }).click();
  const tool = dialog.getByRole('group', { name: 'Tool 1', exact: true });
  await tool.getByRole('textbox', { name: 'Name', exact: true }).fill('get_weather');
  await tool.getByRole('textbox', { name: /^Description/ }).fill('The weather in a city');
  await dialog.getByRole('button', { name: /Tool choice/ }).click();
  await page.getByRole('option', { name: /^get_weather/ }).click();
  await screenshot(page, 'configure-tools');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Caching', exact: true }).click();
  await page.getByRole('button', { name: /Prompt caching/ }).click();
  await page.getByRole('option', { name: /^Tools, system instructions, and messages/ }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByText('Tool call: get_weather').waitFor();
  await page.getByText('Tokens written to cache').waitFor();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  // Only a saved draft can become a version
  await page
    .getByRole('button', { name: 'Create version', exact: true, disabled: false })
    .waitFor();
  await screenshot(page, 'prompt-builder-tools');
  const { prompt } = await api(`/bedrock/prompts/${promptId}`);
  const { tools, toolChoice } = prompt.toolConfiguration;
  if (
    tools[0]?.name !== 'get_weather' ||
    toolChoice.name !== 'get_weather' ||
    prompt.caching !== 'MESSAGES' ||
    prompt.template?.hasOtherContent
  ) {
    throw new Error(`Unexpected tools: ${JSON.stringify(prompt)}`);
  }
}

async function managePrompt(page) {
  log('Prompt details: edit, tags, version page');
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: promptName })
    .click();
  await page.getByRole('heading', { level: 2, name: 'Prompt draft' }).waitFor();
  await page.getByRole('button', { name: 'Edit overview' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit prompt' });
  await editDialog.getByRole('textbox', { name: /^Description/ }).fill('Edited');
  await editDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Prompt ${promptName} updated.`);
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const tagsDialog = page.getByRole('dialog', { name: 'Manage tags' });
  await tagsDialog.getByRole('button', { name: 'Add new tag' }).click();
  await tagsDialog.getByRole('textbox', { name: 'Key' }).fill('team');
  await tagsDialog.getByRole('textbox', { name: /^Value/ }).fill('lc');
  await tagsDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Tags of the prompt updated.');
  await screenshot(page, 'prompt-details');

  await page.getByRole('link', { name: 'Version 1' }).click();
  await page.getByRole('heading', { level: 1, name: 'Version 1' }).waitFor();
  await page.getByRole('heading', { level: 2, name: 'Test window' }).waitFor();
  await screenshot(page, 'version-details');
}

async function deletePrompt(page) {
  log('Delete the version and the prompt');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, 'Delete version 1?');
  await expectFlash(page, `Version 1 of ${promptName} deleted.`);
  await page.getByText('No versions').waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  await confirmTypedDelete(page, 'Delete prompt?');
  await expectFlash(page, `Prompt ${promptName} deleted.`);
  promptId = '';
}

async function cleanUp() {
  if (!promptId) return;
  await fetch(`${API_URL}/bedrock/prompts/${promptId}`, { method: 'DELETE' });
  log(`Cleaned up prompt ${promptId}`);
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
    await createPrompt(page);
    await buildPrompt(page);
    await configureTools(page);
    await managePrompt(page);
    await deletePrompt(page);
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
  console.error(`[bedrock-prompt-management smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
