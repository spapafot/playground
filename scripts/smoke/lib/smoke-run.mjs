// What the newer smoke scripts share: the browser, the problem log, screenshots and the API.
// run-all.mjs only runs the files next to it, so this folder is never started on its own.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const WARM_UP_SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 600;
const VIEWPORT = { width: 1440, height: 1000 };
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

/** A suffix no earlier run has used, for the names of test resources. */
export function uniqueSuffix() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Calls the Playground API. A 404 is returned, so clean-up can delete what is gone already. */
export async function api(method, apiPath, body) {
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

/** Long-polls a queue and returns the bodies of the messages that arrived. */
export async function receiveBodies(queueName, attempts = 4) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const response = await api('POST', `/sqs/queues/${queueName}/receive`, {
      maxMessages: 10,
      waitTimeSeconds: 5,
    });
    const { messages } = await response.json();
    if (messages.length > 0) return messages.map((message) => message.body);
  }
  return [];
}

/**
 * Runs one smoke script: `walk` gets the page and the helpers below, `cleanUp` always runs, and
 * the process fails when a step throws or when the browser reported an error.
 */
export async function runSmoke({ name, warmUpPaths, walk, cleanUp }) {
  const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', name);
  mkdirSync(screenshotDirectory, { recursive: true });
  const problems = [];
  let screenshotIndex = 0;
  let isWarmingUp = true;
  let hasTransientError = false;

  const log = (message) => console.log(`[${name} smoke] ${message}`);

  function recordProblem(problem) {
    if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) hasTransientError = true;
    else if (!isWarmingUp) problems.push(problem);
  }

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  page.on('console', (message) => {
    if (message.type() === 'error') recordProblem(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 400) {
      recordProblem(`API ${response.request().method()} ${response.url()} -> ${response.status()}`);
    }
  });

  async function screenshot(label) {
    screenshotIndex += 1;
    const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
    await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
  }

  /** Opens a page, and reloads it once when the dev server was re-bundling its dependencies. */
  async function openPage(pagePath) {
    hasTransientError = false;
    await page.goto(`${BASE_URL}${pagePath}`);
    await page.waitForLoadState('networkidle').catch(() => {});
    if (!hasTransientError) return;
    log(`Reloading ${pagePath} after a dev server re-bundle`);
    await page.reload();
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  const expectText = (text) => page.getByText(text).first().waitFor();

  async function chooseOption(field, option) {
    await page.getByRole('button', { name: field }).click();
    await page.getByRole('option', { name: option }).first().click();
  }

  /** Replaces the text of the nth code editor through ace, which avoids its bracket pairing. */
  async function setEditorText(text, editorIndex = 0) {
    const editor = page.locator('.ace_editor').nth(editorIndex);
    await editor.waitFor();
    await editor.evaluate((element, value) => {
      element.env.editor.setValue(value, 1);
    }, text);
    // The code editor reports changes after a short delay
    await page.waitForTimeout(EDITOR_SETTLE_MS);
  }

  async function confirmDeletion() {
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('delete').fill('delete');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  }

  try {
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
    await walk({
      page,
      log,
      openPage,
      screenshot,
      expectText,
      chooseOption,
      setEditorText,
      confirmDeletion,
    });
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : error}`);
    await screenshot('failure').catch(() => {});
  } finally {
    await cleanUp();
    await browser.close();
  }

  if (problems.length > 0) {
    log(`FAILED with ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);
    process.exitCode = 1;
    return;
  }
  log(`PASSED. Screenshots in ${screenshotDirectory}`);
}
