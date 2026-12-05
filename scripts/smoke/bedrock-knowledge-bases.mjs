// Browser smoke test for the Bedrock knowledge-bases area: the list with "How it works", the
// Create Managed KB form (a new service role, the KB and its S3 data source), a sync and the data
// source page with its sync history, adding and deleting a data source, editing the KB, its tags,
// and deleting the KB from the list. Needs the API, the web dev server and the emulator running.
// Everything it creates (KB, role, bucket) is deleted at the end.
// Usage: node scripts/smoke/bedrock-knowledge-bases.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const VIEWPORT = { width: 1440, height: 1000 };
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const KNOWLEDGE_BASE_ID_IN_URL = /\/bedrock\/knowledge-bases\/([0-9a-zA-Z]{10})$/;
const NAME_PREFIX = 'lc-bedrock-knowledge';
const GONE_POLL_ATTEMPTS = 10;
const GONE_POLL_INTERVAL_MS = 1000;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-knowledge-bases');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const knowledgeBaseName = `${NAME_PREFIX}-smoke-${suffix}`;
const dataSourceName = `${knowledgeBaseName}-data-source`;
const secondDataSourceName = `${knowledgeBaseName}-data-source-2`;
const roleName = `${NAME_PREFIX}-smoke-role-${suffix}`;
const bucketName = `${NAME_PREFIX}-smoke-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let knowledgeBaseId = '';

function log(message) {
  console.log(`[bedrock-knowledge-bases smoke] ${message}`);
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
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

function watchForProblems(page) {
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.text().startsWith('Failed to load resource')) return;
    recordProblem(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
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
    for (const warmUpPath of [
      '/bedrock/knowledge-bases',
      '/bedrock/knowledge-bases/create-knowledge-base-managed',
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

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

async function createBucket() {
  await api('/s3/buckets', jsonInit('POST', { name: bucketName }));
  for (const key of ['docs/leave.txt', 'docs/travel.txt', 'other/ignored.txt']) {
    await api(`/s3/buckets/${bucketName}/object?key=${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain' },
      body: `Text of ${key}.`,
    });
  }
  log(`Created bucket ${bucketName}`);
}

function dataSourceRow(page, name) {
  return page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) });
}

async function listPage(page) {
  log('Knowledge Bases (KB) list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases`,
    page.getByRole('heading', { level: 1, name: 'Knowledge Bases (KB)' }),
  );
  await page.getByRole('heading', { level: 2, name: /How it works/ }).waitFor();
  await page.getByText('2. Integrate with agents through Gateway').waitFor();
  await page.getByPlaceholder('Find KB').waitFor();
  await expectTitle(page, 'Knowledge Base | Amazon Bedrock');
  await screenshot(page, 'list');
}

async function createKnowledgeBase(page) {
  log('Create Managed Knowledge Base (KB)');
  await page.getByRole('button', { name: 'Create Managed KB' }).last().click();
  await page
    .getByRole('heading', { level: 1, name: 'Create Managed Knowledge Base (KB)' })
    .waitFor();
  await expectTitle(page, 'Create Managed Knowledge Base (KB) | Amazon Bedrock');
  const nameInput = page.getByRole('textbox', { name: 'KB name' });
  if (!/^knowledge-base-quick-start-[a-z0-9]{5}$/.test(await nameInput.inputValue())) {
    throw new Error('The KB name has no console default.');
  }
  await nameInput.fill(knowledgeBaseName);
  const dataSourceInput = page.getByRole('textbox', { name: 'Data source name' });
  if ((await dataSourceInput.inputValue()) !== dataSourceName) {
    throw new Error('The data source name did not follow the KB name.');
  }
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/docs/`);
  await page.getByRole('button', { name: 'Additional configurations' }).click();
  await page.getByRole('textbox', { name: /KB description/ }).fill('Playground smoke test');
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create Knowledge Base' }).click();

  await page.waitForURL(KNOWLEDGE_BASE_ID_IN_URL);
  knowledgeBaseId = KNOWLEDGE_BASE_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await expectFlash(page, `Knowledge Base ${knowledgeBaseName} created.`);
  await page.getByRole('heading', { level: 1, name: knowledgeBaseName }).waitFor();
  await page.getByText('Active', { exact: true }).first().waitFor();
  await dataSourceRow(page, dataSourceName).waitFor();
  await expectTitle(page, `${knowledgeBaseId} | Knowledge Base | Amazon Bedrock`);
  const { knowledgeBase } = await api(`/bedrock/knowledge-bases/${knowledgeBaseId}`);
  if (!knowledgeBase.roleArn.endsWith(`:role/${roleName}`)) {
    throw new Error(`Unexpected role: ${knowledgeBase.roleArn}`);
  }
  log(`Created ${knowledgeBaseId}`);
  await screenshot(page, 'knowledge-base');
}

async function syncDataSource(page) {
  log('Sync the data source');
  await page.getByRole('radio', { name: `Select ${dataSourceName}` }).check();
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await expectFlash(page, `Sync started for ${dataSourceName}.`);
  await dataSourceRow(page, dataSourceName).getByText('Complete').waitFor();

  log('Data source details and sync history');
  await page.getByRole('link', { name: dataSourceName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: dataSourceName }).waitFor();
  await page.getByText('Amazon S3', { exact: true }).waitFor();
  const historyRow = page.getByRole('table', { name: 'Sync history' }).getByRole('row').nth(1);
  await historyRow.getByText('Complete').waitFor();
  const cells = await historyRow.getByRole('cell').allInnerTexts();
  // Selection, then Sync ID (row header), Status, Start time, Last updated time, Source files
  if (!cells.includes('2')) throw new Error(`The sync did not scan 2 files: ${cells.join(' | ')}`);
  await page.getByRole('link', { name: knowledgeBaseName }).first().waitFor();
  await screenshot(page, 'data-source');
  await page.getByRole('link', { name: knowledgeBaseName }).last().click();
  await page.getByRole('heading', { level: 1, name: knowledgeBaseName }).waitFor();
}

async function addAndDeleteDataSource(page) {
  log('Add data source');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Add data source' }).waitFor();
  const nameInput = page.getByRole('textbox', { name: 'Data source name' });
  if ((await nameInput.inputValue()) !== secondDataSourceName) {
    throw new Error(`Unexpected default data source name: ${await nameInput.inputValue()}`);
  }
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/`);
  await page.getByRole('button', { name: 'Add data source' }).click();
  await expectFlash(page, `Data source ${secondDataSourceName} added.`);
  await dataSourceRow(page, secondDataSourceName).waitFor();

  log('Delete data source');
  await page.getByRole('radio', { name: `Select ${secondDataSourceName}` }).check();
  // The page header's Delete is the first, the data source table's the second
  await page.getByRole('button', { name: 'Delete', exact: true }).nth(1).click();
  const dialog = page.getByRole('dialog', { name: `Delete data source ${secondDataSourceName}?` });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Data source ${secondDataSourceName} is being deleted.`);
  await dataSourceRow(page, secondDataSourceName).waitFor({ state: 'detached' });
}

async function editKnowledgeBase(page) {
  log('Edit Knowledge Base');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit Knowledge Base' }).waitFor();
  await page.getByRole('textbox', { name: /KB description/ }).fill('Edited by the smoke test');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Knowledge Base ${knowledgeBaseName} updated.`);
  await page.getByText('Edited by the smoke test').waitFor();
  await page.getByText('Active', { exact: true }).first().waitFor();
}

async function editTags(page) {
  log('Tags');
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').last().fill('team');
  await dialog.getByPlaceholder('Enter value').last().fill('lc-bedrock-knowledge-smoke');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Tags of the Knowledge Base updated.');
  await page.getByRole('rowheader', { name: 'team' }).waitFor();
  const { tags } = await api(`/bedrock/knowledge-bases/${knowledgeBaseId}/tags`);
  if (tags.team !== 'lc-bedrock-knowledge-smoke') {
    throw new Error(`Unexpected tags: ${JSON.stringify(tags)}`);
  }
  await screenshot(page, 'knowledge-base-edited');
}

async function deleteFromList(page) {
  log('Delete the Knowledge Base from the list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases`,
    page.getByRole('link', { name: knowledgeBaseName, exact: true }),
  );
  await page.getByPlaceholder('Find KB').fill(knowledgeBaseName);
  await page.getByRole('checkbox', { name: `Select ${knowledgeBaseName}` }).check();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Knowledge Base?' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Knowledge Base ${knowledgeBaseName} is being deleted.`);
  await page
    .getByRole('link', { name: knowledgeBaseName, exact: true })
    .waitFor({ state: 'detached' });
  // ListKnowledgeBases can drop a deleting KB a moment before GetKnowledgeBase answers 404
  let status = 0;
  for (let attempt = 0; attempt < GONE_POLL_ATTEMPTS && status !== 404; attempt += 1) {
    if (attempt > 0) await page.waitForTimeout(GONE_POLL_INTERVAL_MS);
    status = (await fetch(`${API_URL}/bedrock/knowledge-bases/${knowledgeBaseId}`)).status;
  }
  if (status !== 404) throw new Error(`The KB still answers ${status}.`);
  knowledgeBaseId = '';
  await screenshot(page, 'after-delete');
}

async function cleanUp() {
  if (knowledgeBaseId) {
    await fetch(`${API_URL}/bedrock/knowledge-bases/${knowledgeBaseId}`, { method: 'DELETE' });
    log(`Cleaned up ${knowledgeBaseId}`);
  }
  const roles = await fetch(`${API_URL}/iam/roles`).then((response) => response.json());
  for (const role of roles.roles ?? []) {
    const name = role.name ?? role.roleName ?? role.RoleName;
    if (name === roleName) {
      await fetch(`${API_URL}/iam/roles/${encodeURIComponent(name)}`, { method: 'DELETE' });
      log(`Deleted role ${name}`);
    }
  }
  await fetch(`${API_URL}/s3/buckets/${bucketName}/empty`, { method: 'POST' });
  await fetch(`${API_URL}/s3/buckets/${bucketName}`, { method: 'DELETE' });
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await createBucket();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await listPage(page);
    await createKnowledgeBase(page);
    await syncDataSource(page);
    await addAndDeleteDataSource(page);
    await editKnowledgeBase(page);
    await editTags(page);
    await deleteFromList(page);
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
  console.error(`[bedrock-knowledge-bases smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
