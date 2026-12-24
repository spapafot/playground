// Browser smoke test for the ECR pages. Needs the API, the web dev server, the emulator, Docker
// and the AWS CLI. It creates a repository in the form, runs the push commands the modal shows
// (docker login, build, save and import, pull) in a real shell, then drives the Images,
// Summary, Permissions and Repository tags tabs, Edit, the image details, the image delete and
// the repository delete. Everything it makes is deleted again, and docker is logged out.
// Usage: node scripts/smoke/ecr.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), PLAYGROUND_SMOKE_SHELL (powershell or bash; default by platform).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const REGISTRY_HOST = new URL(process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297').host;
const STEP_TIMEOUT_MS = 20_000;
const COMMAND_TIMEOUT_MS = 180_000;
const SETTLE_MS = 1500;
// The Windows tab runs in PowerShell; PLAYGROUND_SMOKE_SHELL=bash runs the macOS / Linux tab in
// bash instead (Git Bash on Windows)
const USE_POWERSHELL =
  (process.env.PLAYGROUND_SMOKE_SHELL ?? (process.platform === 'win32' ? 'powershell' : 'bash')) ===
  'powershell';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory = process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ecr');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const repositoryName = `lc-ecr-smoke-${suffix}`;
const repositoryPath = `/ecr/private-registry/repositories/${encodeURIComponent(repositoryName)}`;
const buildDirectory = mkdtempSync(path.join(os.tmpdir(), 'playground-ecr-smoke-'));

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[ecr smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(method, apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`, { method });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
}

function runShell(command) {
  const [shell, args] = USE_POWERSHELL
    ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command]]
    : ['bash', ['-c', command]];
  return execFileSync(shell, args, {
    cwd: buildDirectory,
    encoding: 'utf8',
    timeout: COMMAND_TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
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
    for (const warmUpPath of [
      '/ecr/private-registry/repositories',
      `${repositoryPath}?tab=summary`,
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
  await page.getByText(text, { exact: false }).first().waitFor();
}

async function createRepositoryInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/ecr/private-registry/repositories/create`,
    page.getByRole('heading', { name: 'Create private repository' }),
  );
  await page.getByText(`${REGISTRY_HOST}/`).waitFor();
  await page.getByRole('textbox', { name: 'Repository name' }).fill(repositoryName);
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Successfully created private repository, ${repositoryName}.`);
  await page.getByRole('heading', { level: 1, name: repositoryName }).waitFor();
  await page.getByText('No images to display.').waitFor();
  log('Created the repository in the form');
}

async function runPushCommands(page) {
  await page.getByRole('button', { name: 'View push commands' }).first().click();
  const dialog = page.getByRole('dialog', { name: `Push commands for ${repositoryName}` });
  await dialog.waitFor();
  await dialog.getByRole('tab', { name: USE_POWERSHELL ? 'Windows' : 'macOS / Linux' }).click();
  await screenshot(page, 'push-commands');
  const commands = [];
  for (let step = 1; step <= 4; step += 1) {
    commands.push(await dialog.getByLabel(`Step ${step} command`, { exact: true }).innerText());
  }
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  if (commands.join('\n').includes('docker push'))
    problems.push('The push commands use docker push');

  writeFileSync(path.join(buildDirectory, 'hello.txt'), `hello from ${repositoryName}\n`);
  writeFileSync(
    path.join(buildDirectory, 'Dockerfile'),
    'FROM scratch\nCOPY hello.txt /hello.txt\n',
  );
  const labels = ['docker login', 'docker build', 'docker save and import', 'docker pull'];
  for (const [index, command] of commands.entries()) {
    log(`Running step ${index + 1}: ${labels[index]}`);
    // A step can hold several lines; each one runs as its own command
    const outputs = command
      .split('\n')
      .filter(Boolean)
      .map((line) => runShell(line));
    // A failed login would only show at the pull, with an error that names another cause
    if (index === 0 && !outputs.join('\n').includes('Login Succeeded')) {
      throw new Error('docker login did not succeed');
    }
  }
  log('Login, build, import and pull all succeeded');
}

async function checkImagesTab(page) {
  await openPage(page, `${BASE_URL}${repositoryPath}`, page.getByRole('tab', { name: 'Images' }));
  const row = page.getByRole('row').filter({ hasText: 'latest' });
  await row.waitFor();
  await row.getByText('Image', { exact: true }).waitFor();
  // The docker pull of step 4 sets "Last pulled at"
  const cells = await row.getByRole('cell').allInnerTexts();
  if (cells.at(-1)?.trim() === '-') problems.push('Last pulled at stayed empty after docker pull');
  await screenshot(page, 'images-tab');

  await page.getByRole('checkbox', { name: 'Select latest' }).check();
  await page.getByRole('button', { name: 'Details' }).click();
  await page.getByRole('heading', { level: 1, name: 'latest' }).waitFor();
  await page.getByText(`${REGISTRY_HOST}/${repositoryName}:latest`).waitFor();
  await page.getByLabel('Image manifest', { exact: true }).waitFor();
  await screenshot(page, 'image-details');
  log('Images tab and image details show the imported image');
}

async function checkSummaryAndEdit(page) {
  await openPage(
    page,
    `${BASE_URL}${repositoryPath}?tab=summary`,
    page.getByText('Repository details'),
  );
  await page.getByRole('region', { name: `${repositoryName} pull counts` }).waitFor();
  await page.getByRole('link', { name: 'No statements' }).waitFor();
  await screenshot(page, 'summary-tab');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { name: 'Edit private repository' }).waitFor();
  await page.getByRole('radio', { name: /^Immutable/ }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Successfully updated private repository, ${repositoryName}.`);
  await page.getByText('Immutable', { exact: true }).waitFor();
  log('Summary tab and Edit work');
}

async function checkPermissionsAndTags(page) {
  await openPage(
    page,
    `${BASE_URL}${repositoryPath}?tab=permissions`,
    page.getByText('This repository has no repository policy.'),
  );
  await page.getByRole('button', { name: 'Edit policy JSON' }).first().click();
  const policyDialog = page.getByRole('dialog', { name: 'Edit policy JSON' });
  await policyDialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Successfully updated the policy of ${repositoryName}.`);
  await page
    .getByLabel('Repository policy', { exact: true })
    .getByText(/AllowPull/)
    .waitFor();
  await screenshot(page, 'permissions-tab');

  await openPage(
    page,
    `${BASE_URL}${repositoryPath}?tab=tags`,
    page.getByRole('button', { name: 'Manage tags' }),
  );
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const tagsDialog = page.getByRole('dialog', { name: 'Manage tags' });
  await tagsDialog.getByRole('button', { name: 'Add new tag' }).click();
  await tagsDialog.getByPlaceholder('Enter key').fill('team');
  await tagsDialog.getByPlaceholder('Enter value').fill('smoke');
  await tagsDialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Successfully updated the tags of ${repositoryName}.`);
  await page.getByRole('cell', { name: 'smoke' }).waitFor();
  await screenshot(page, 'tags-tab');
  log('Permissions and Repository tags work');
}

async function deleteImageAndRepository(page) {
  await openPage(
    page,
    `${BASE_URL}${repositoryPath}`,
    page.getByRole('row').filter({ hasText: 'latest' }),
  );
  await page.getByRole('checkbox', { name: 'select all active images' }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const imagesDialog = page.getByRole('dialog').filter({ hasText: 'To confirm deletion' });
  await imagesDialog.getByRole('textbox').fill('delete');
  await imagesDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `from ${repositoryName}.`);
  await page.getByText('No images to display.').waitFor();

  await openPage(
    page,
    `${BASE_URL}/ecr/private-registry/repositories`,
    page.getByRole('link', { name: repositoryName }),
  );
  await page.getByRole('radio', { name: `Select ${repositoryName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const repositoryDialog = page.getByRole('dialog', { name: `Delete ${repositoryName}?` });
  await repositoryDialog.getByRole('textbox').fill('delete');
  await repositoryDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted private repository, ${repositoryName}.`);
  await page.getByRole('link', { name: repositoryName }).waitFor({ state: 'detached' });
  log('Deleted the image and the repository');
}

async function cleanUp() {
  await api('DELETE', `/ecr/repositories/${encodeURIComponent(repositoryName)}`).catch(() => {});
  for (const command of [
    `docker logout ${REGISTRY_HOST}`,
    `docker rmi ${repositoryName}:latest ${REGISTRY_HOST}/${repositoryName}:latest`,
  ]) {
    try {
      runShell(command);
    } catch {
      // Already gone
    }
  }
  rmSync(buildDirectory, { recursive: true, force: true });
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createRepositoryInForm(page);
    await runPushCommands(page);
    await checkImagesTab(page);
    await checkSummaryAndEdit(page);
    await checkPermissionsAndTags(page);
    await deleteImageAndRepository(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(`[ecr smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  log('All checks passed');
}

await main();
