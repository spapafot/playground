// Browser smoke test for the Amazon Bedrock catalog area: the Overview, the Model catalog
// (filters, find, table view), a model's details page, the Playground (a model from
// the modal and from "Open in playground", Run, configurations, Clear, a long chat that scrolls
// while the prompt stays in view, Compare mode with a model that refuses, also in narrow windows)
// and the Tokenizer. Needs the API, the web dev server and the emulator running. The area creates no resources: it reads
// the catalog and calls Converse and CountTokens, so there is nothing to clean up.
// Usage: node scripts/smoke/bedrock-catalog.mjs [screenshot directory]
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
const EMULATOR_REPLY = 'No language model runs in this emulator';
const MODEL_ID = 'anthropic.claude-sonnet-4-5-20250929-v1:0';
const MODEL_NAME = 'Claude Sonnet 4.5';
const PROMPT_LABEL = /Write a prompt/;
const LAPTOP_WINDOW = { width: 1440, height: 900 };
const NARROW_WINDOW_WIDTHS = [1024, 900, 700];

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-catalog');
mkdirSync(screenshotDirectory, { recursive: true });

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let isRefusalExpected = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[bedrock-catalog smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function apiJson(apiPath, init) {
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
    if (isRefusalExpected && url.endsWith('/converse-stream') && response.status() === 400) return;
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
      '/bedrock/overview',
      '/bedrock/model-catalog',
      `/bedrock/model-catalog/${encodeURIComponent(MODEL_ID)}`,
      '/bedrock/playground',
      '/bedrock/tokenizer',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

function mainArea(page) {
  return page.getByRole('main');
}

async function chooseModel(page, provider, modelName) {
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: provider, exact: true }).click();
  await dialog
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: modelName, exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await dialog.waitFor({ state: 'hidden' });
}

async function overview(page) {
  log('Overview');
  await openPage(
    page,
    `${BASE_URL}/bedrock/overview`,
    page.getByRole('heading', { level: 1, name: /Overview/ }),
  );
  await expectTitle(page, 'Overview | Amazon Bedrock');
  const hrefs = await mainArea(page)
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')).filter(Boolean));
  const outside = hrefs.filter((href) => !href.startsWith('/bedrock/'));
  if (outside.length > 0) throw new Error(`Overview links outside Bedrock: ${outside.join(', ')}`);
  await screenshot(page, 'overview');
  await page.getByRole('link', { name: 'View Model catalog' }).click();
}

async function modelCatalog(page) {
  log('Model catalog: count, filters, find and table view');
  await page.getByRole('heading', { level: 1, name: /Model catalog/ }).waitFor();
  await expectTitle(page, 'Model Catalog | Amazon Bedrock');
  const { models } = await apiJson('/bedrock/foundation-models');
  await page.getByRole('heading', { level: 1, name: `Model catalog (${models.length})` }).waitFor();
  await screenshot(page, 'model-catalog');

  const anthropicCount = models.filter((model) => model.providerName === 'Anthropic').length;
  await page.getByRole('checkbox', { name: `Anthropic (${anthropicCount})` }).check();
  await page.getByRole('searchbox', { name: 'Find models' }).fill('sonnet 4.5');
  await page.getByText('1 match').first().waitFor();
  await page.getByRole('button', { name: 'table view' }).click();
  const table = page.getByRole('table', { name: 'Serverless models' });
  await table.getByRole('cell', { name: MODEL_ID }).waitFor();
  await screenshot(page, 'model-catalog-table');
  await page.getByRole('button', { name: 'grid view' }).click();
  await page.getByRole('link', { name: MODEL_NAME, exact: true }).click();
}

async function modelDetails(page) {
  log('Model details');
  await page.getByRole('heading', { level: 1, name: MODEL_NAME }).waitFor();
  await expectTitle(page, `${MODEL_ID} | Model Catalog`);
  await page.getByText('Lifecycle status').waitFor();
  await page.getByRole('heading', { name: /Cross-region inference/ }).waitFor();
  await screenshot(page, 'model-details');
  await page.getByRole('button', { name: 'Open in playground' }).click();
}

async function runPrompt(page, prompt) {
  const replies = page.getByText(EMULATOR_REPLY);
  const before = await replies.count();
  await page.getByRole('textbox', { name: PROMPT_LABEL }).fill(prompt);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await replies.nth(before).waitFor();
}

async function playground(page) {
  log('Playground: Open in playground, Run, configurations and Clear');
  await page.getByRole('heading', { level: 1, name: 'Playground' }).waitFor();
  await page.getByRole('heading', { level: 2, name: MODEL_NAME }).waitFor();
  await page.getByText('No model runs in the emulator').waitFor();
  await runPrompt(page, 'Hello there');
  await page.getByText('end_turn').waitFor();

  await page.getByRole('button', { name: 'Open configurations' }).click();
  await page.getByRole('spinbutton', { name: 'Maximum length' }).fill('5');
  await page.getByRole('textbox', { name: 'System prompts' }).fill('You are terse.');
  await page.getByRole('textbox', { name: PROMPT_LABEL }).fill('Tell me more');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByText('max_tokens').waitFor();
  await screenshot(page, 'playground-chat');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByText('Write a prompt and choose Run to generate a response.').waitFor();

  log('Playground: choose a model in the Select model modal');
  await openPage(
    page,
    `${BASE_URL}/bedrock/playground`,
    page.getByRole('heading', { name: 'Select a model to get started' }),
  );
  await page.getByRole('button', { name: 'Select model' }).click();
  await chooseModel(page, 'Amazon', 'Nova Pro');
  await page.getByRole('heading', { level: 2, name: 'Nova Pro' }).waitFor();
  await runPrompt(page, 'Hello from the smoke test');
  await screenshot(page, 'playground-nova');
}

/** Run stays inside the window without scrolling the page, and every chat shows its end. */
async function expectPromptInView(page) {
  // The chats go to their end in the frame after a change of the window
  await page.waitForTimeout(SETTLE_MS);
  const run = await page.getByRole('button', { name: 'Run', exact: true }).boundingBox();
  const runBottom = run.y + run.height;
  const { height } = page.viewportSize();
  if (runBottom > height) {
    throw new Error(`Run ends at ${runBottom} px in a window of ${height} px`);
  }
  const distances = await page
    .getByRole('region', { name: /^Chat with/ })
    .evaluateAll((chats) =>
      chats.map((chat) => chat.scrollHeight - chat.clientHeight - chat.scrollTop),
    );
  if (distances.some((distance) => distance > 8)) {
    throw new Error(`A chat does not show its end: ${distances.join(', ')} px below`);
  }
}

async function longChat(page) {
  log('Playground: a long chat scrolls in its own area');
  const normalWindow = page.viewportSize();
  await page.setViewportSize(LAPTOP_WINDOW);
  for (const prompt of ['One', 'Two', 'Three', 'Four', 'Five']) await runPrompt(page, prompt);
  await expectPromptInView(page);
  const chat = page.getByRole('region', { name: 'Chat with Nova Pro' });
  const isScrolling = await chat.evaluate((area) => area.scrollHeight > area.clientHeight);
  if (!isScrolling) throw new Error('The long chat does not scroll in its own area');
  await page.screenshot({ path: path.join(screenshotDirectory, 'long-chat-window.png') });
  await page.setViewportSize(normalWindow);
}

/** The readings and the chats of the compared models stay inside their columns. */
async function narrowCompare(page) {
  log('Playground: compared models in narrow windows');
  const normalWindow = page.viewportSize();
  await page.setViewportSize(LAPTOP_WINDOW);
  await expectPromptInView(page);
  for (const width of NARROW_WINDOW_WIDTHS) {
    await page.setViewportSize({ width, height: LAPTOP_WINDOW.height });
    await page.waitForTimeout(SETTLE_MS);
    const tooWide = await page
      .locator('.bedrock-playground, .bedrock-playground *')
      .evaluateAll((elements) =>
        elements
          .filter((element) => {
            const { overflowX } = globalThis.getComputedStyle(element);
            const canScroll = overflowX === 'auto' || overflowX === 'scroll';
            return canScroll && element.scrollWidth > element.clientWidth + 1;
          })
          .map((element) => String(element.className)),
      );
    if (tooWide.length > 0) {
      throw new Error(`Scrolls sideways at ${width} px: ${tooWide.join(', ')}`);
    }
    await page.screenshot({ path: path.join(screenshotDirectory, `compare-${width}.png`) });
  }
  await page.setViewportSize(normalWindow);
}

async function compareMode(page) {
  log('Playground: compare three models, one of which refuses');
  await page.getByText('Compare mode', { exact: true }).click();
  await page.getByRole('button', { name: 'Add model' }).click();
  const second = page.getByRole('region', { name: 'Model 2' });
  const third = page.getByRole('region', { name: 'Model 3' });
  await second.getByRole('button', { name: 'Select model' }).click();
  await chooseModel(page, 'Anthropic', MODEL_NAME);
  await third.getByRole('button', { name: 'Select model' }).click();
  await chooseModel(page, 'Cohere', 'Command Light (cohere.command-light-text-v14)');
  await second.getByRole('button', { name: 'Open configurations' }).click();
  await second.getByRole('spinbutton', { name: 'Maximum length' }).fill('5');
  await screenshot(page, 'playground-compare-configurations');
  await second.getByRole('button', { name: 'Close configurations' }).click();
  isRefusalExpected = true;
  await page.getByRole('textbox', { name: PROMPT_LABEL }).fill('Compare this');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await second.getByText('max_tokens').waitFor();
  await third.getByText('Failed to run the prompt').waitFor();
  await page
    .getByRole('region', { name: 'Model 1' })
    .getByText('Compare this', { exact: true })
    .waitFor();
  isRefusalExpected = false;
  await screenshot(page, 'playground-compare');
}

async function tokenizer(page) {
  log('Tokenizer');
  await openPage(
    page,
    `${BASE_URL}/bedrock/tokenizer`,
    page.getByRole('heading', { level: 1, name: /Tokenizer/ }),
  );
  await expectTitle(page, 'Tokenizer | Amazon Bedrock');
  await page.getByRole('button', { name: 'Select model' }).click();
  await chooseModel(page, 'Anthropic', MODEL_NAME);
  await page.getByRole('button', { name: 'Insert sample text' }).click();
  const prompt = await page.getByRole('textbox', { name: PROMPT_LABEL }).inputValue();
  await page.getByRole('button', { name: 'Count tokens' }).click();
  const { inputTokens } = await apiJson('/bedrock/runtime/count-tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId: MODEL_ID, messages: [{ role: 'user', text: prompt }] }),
  });
  await page.getByText(inputTokens.toLocaleString('en-US'), { exact: true }).waitFor();
  log(`Counted ${inputTokens} tokens`);
  await screenshot(page, 'tokenizer');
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
    await overview(page);
    await modelCatalog(page);
    await modelDetails(page);
    await playground(page);
    await longChat(page);
    await compareMode(page);
    await narrowCompare(page);
    await tokenizer(page);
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
}

if (problems.length > 0) {
  console.error(`[bedrock-catalog smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
