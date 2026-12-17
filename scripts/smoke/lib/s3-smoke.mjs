// What the S3 area smoke scripts share: the browser, the problem log, screenshots, API calls and
// the steps every area repeats (choose in a select, delete with a typed confirmation, edit JSON).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const EDITOR_SETTLE_MS = 500;
const SCREENSHOT_SETTLE_MS = 400;
const VIEWPORT = { width: 1440, height: 1000 };
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

/** A short random suffix for resource names. */
export function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Calls the S3 API; a missing resource answers null, every other failure throws. */
export async function s3Api(method, apiPath, body) {
  const response = await fetch(`${API_URL}/s3${apiPath}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
}

export async function putTextObject(bucket, key, text) {
  const objectPath = `/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`;
  const response = await fetch(`${API_URL}${objectPath}`, { method: 'PUT', body: text });
  if (!response.ok) throw new Error(`PUT ${objectPath} answered ${response.status}`);
}

export async function removeBucket(name) {
  await s3Api('POST', `/buckets/${name}/empty`);
  await s3Api('DELETE', `/buckets/${name}`);
}

/** Deletes a role that a create form made. A role that is gone is fine. */
export async function removeRole(name) {
  const response = await fetch(`${API_URL}/iam/roles/${encodeURIComponent(name)}`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`DELETE role ${name} answered ${response.status}: ${await response.text()}`);
  }
}

/**
 * Runs the given steps in one browser page and exits with 1 when a step fails, the console logs an
 * error or an API call fails. Cleanup runs either way.
 */
export async function runSmoke({ name, steps, cleanUp, warmUpPaths }) {
  const screenshotDirectory =
    process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', `s3-${name}`);
  mkdirSync(screenshotDirectory, { recursive: true });
  const problems = [];
  let isWarmingUp = false;
  let transientErrorCount = 0;
  let screenshotIndex = 0;
  let expectedFailure = null;

  const log = (message) => console.log(`[s3-${name} smoke] ${message}`);

  function recordProblem(problem) {
    if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) transientErrorCount += 1;
    else if (!isWarmingUp) problems.push(problem);
  }

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  page.on('console', (message) => {
    if (message.type() !== 'error' || message.text().startsWith('Failed to load resource')) return;
    recordProblem(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
  page.on('response', (response) => {
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 400) return;
    const failure = `API ${response.request().method()} ${url} -> ${response.status()}`;
    if (expectedFailure?.test(failure)) expectedFailure = null;
    else recordProblem(failure);
  });

  const smoke = {
    page,
    log,
    /** Opens a path, with one reload when the dev server re-bundled its dependencies. */
    async open(urlPath, readyLocator) {
      const transientErrorsBefore = transientErrorCount;
      await page.goto(`${BASE_URL}${urlPath}`);
      try {
        await readyLocator.waitFor();
      } catch (error) {
        if (transientErrorCount === transientErrorsBefore) throw error;
        await page.goto(`${BASE_URL}${urlPath}`);
        await readyLocator.waitFor();
      }
    },
    async screenshot(label) {
      screenshotIndex += 1;
      // A page that just opened may still be loading its own chunk and data
      await page.waitForTimeout(SCREENSHOT_SETTLE_MS);
      const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
      await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
    },
    /** Lets the next matching API failure pass, for steps that show an error on purpose. */
    expectApiFailure(pattern) {
      expectedFailure = pattern;
    },
    heading: (text) => page.getByRole('heading', { name: text }).first(),
    button: (text) => page.getByRole('button', { name: text, exact: true }).first(),
    field: (label) => page.getByRole('textbox', { name: label }).first(),
    async expectText(text) {
      await page.getByText(text, { exact: false }).first().waitFor();
    },
    async choose(selectName, optionText) {
      await page.getByRole('button', { name: selectName }).first().click();
      await page.getByRole('option', { name: optionText }).first().click();
    },
    async selectRow(rowName) {
      await page.getByRole('radio', { name: `Select ${rowName}`, exact: true }).check();
    },
    async chooseAction(menuName, itemName) {
      await page.getByRole('button', { name: menuName, exact: true }).first().click();
      await page.getByRole('menuitem', { name: itemName, exact: true }).click();
    },
    async typeIntoCodeEditor(text) {
      const editor = page.locator('.ace_editor').first();
      await editor.waitFor();
      await editor.click();
      await page.keyboard.press('ControlOrMeta+A');
      // Typing key by key races ace's live autocompletion, which swallows some keys
      await page.keyboard.insertText(text);
      // The code editor reports changes after a short delay
      await page.waitForTimeout(EDITOR_SETTLE_MS);
    },
    /** Types the confirmation into the open delete dialog and waits for the success message. */
    async confirmDelete(confirmationText, successText) {
      const dialog = page.getByRole('dialog').filter({ visible: true });
      await dialog.getByRole('textbox').fill(confirmationText);
      await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
      await smoke.expectText(successText);
    },
  };

  try {
    log('Warming up the dev server');
    isWarmingUp = true;
    for (const warmUpPath of warmUpPaths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
    for (const [stepName, step] of Object.entries(steps)) {
      await step(smoke);
      log(`Checked ${stepName}`);
    }
  } catch (error) {
    await smoke.screenshot('failed-step').catch(() => {});
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp().catch((error) => log(`Cleanup failed: ${error.message}`));
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(`[s3-${name} smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  log('All checks passed');
}
