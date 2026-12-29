// Browser smoke test for the Bedrock knowledge-bases area: the list with "How it works", the
// Create Managed KB form (a new service role, the KB and its S3 data source), a sync and the data
// source page with its sync history, adding and deleting a data source, editing the KB, its tags,
// and deleting the KB from the list. Then the wizard for a KB with a vector store on Amazon S3
// Vectors, its sync, the new index in Amazon S3 and the Test page, then a custom data source with
// single documents, and a KB on an OpenSearch Serverless collection that does not exist, whose failed
// files the page has to name. Needs the API, the web dev server and the emulator running.
// Everything it creates (KBs, roles, bucket, vector bucket) is deleted at the end.
// Usage: node scripts/smoke/bedrock-knowledge-bases.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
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
const SETTLE_MS = 1500;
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
const vectorKnowledgeBaseName = `${knowledgeBaseName}-vector`;
const vectorRoleName = `${roleName}-vector`;
const openSearchKnowledgeBaseName = `${knowledgeBaseName}-opensearch`;
const MISSING_COLLECTION_ARN =
  'arn:aws:aoss:us-east-1:000000000000:collection/lcmissing0collection';
const customDataSourceName = `${NAME_PREFIX}-smoke-faq`;
const EMBEDDING_MODEL = /Titan Text Embeddings V2/;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let isRefusalExpected = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let knowledgeBaseId = '';
let vectorKnowledgeBaseId = '';
let vectorStore = null;
let openSearchKnowledgeBaseId = '';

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
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 400) return;
    if (isRefusalExpected && url.endsWith('/knowledge-bases') && response.status() === 400) return;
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
      '/bedrock/knowledge-bases/create-knowledge-base-vector-store',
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
  const locationInput = page.getByRole('textbox', { name: 'S3 URI' });
  await locationInput.fill(`s3://${bucketName}-gone/docs/`);
  await page.getByRole('button', { name: 'Additional configurations', exact: true }).click();
  await page.getByRole('textbox', { name: /KB description/ }).fill('Playground smoke test');
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  isRefusalExpected = true;
  await page.getByRole('button', { name: 'Create Knowledge Base' }).click();
  await page.getByText(`The bucket ${bucketName}-gone does not exist.`).first().waitFor();
  isRefusalExpected = false;
  await locationInput.fill(`s3://${bucketName}/docs/`);
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create Knowledge Base' }).click();

  await page.waitForURL(KNOWLEDGE_BASE_ID_IN_URL);
  knowledgeBaseId = KNOWLEDGE_BASE_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await expectFlash(page, `Knowledge Base ${knowledgeBaseName} created.`);
  await page.getByRole('heading', { level: 1, name: knowledgeBaseName }).waitFor();
  await page.getByText('Available', { exact: true }).first().waitFor();
  await dataSourceRow(page, dataSourceName).waitFor();
  await expectTitle(page, `${knowledgeBaseName} | Knowledge Base | Amazon Bedrock`);
  const { knowledgeBase } = await api(`/bedrock/knowledge-bases/${knowledgeBaseId}`);
  if (!knowledgeBase.roleArn.endsWith(`:role/${roleName}`)) {
    throw new Error(`Unexpected role: ${knowledgeBase.roleArn}`);
  }
  log(`Created ${knowledgeBaseId}`);
  await screenshot(page, 'knowledge-base');
}

async function syncDataSource(page) {
  log('Sync the data source');
  await page.getByRole('checkbox', { name: `Select ${dataSourceName}` }).check();
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await expectFlash(page, `Sync started for ${dataSourceName}.`);
  await dataSourceRow(page, dataSourceName).getByText('Complete').waitFor();

  log('Data source details and sync history');
  await page.getByRole('link', { name: dataSourceName, exact: true }).click();
  await page
    .getByRole('heading', { level: 1, name: `Data source: ${dataSourceName}`, exact: true })
    .waitFor();
  await page.getByText('Amazon S3', { exact: true }).waitFor();
  const historyRow = page.getByRole('table', { name: 'Sync history' }).getByRole('row').nth(1);
  await historyRow.getByText('Complete').waitFor();
  const cells = await historyRow.getByRole('cell').allInnerTexts();
  // Status, Start time, Last updated time, Source files
  if (!cells.includes('2')) throw new Error(`The sync did not scan 2 files: ${cells.join(' | ')}`);
  await page.getByRole('link', { name: knowledgeBaseName }).first().waitFor();
  await screenshot(page, 'data-source');
  await page.getByRole('link', { name: knowledgeBaseName }).first().click();
  await page.getByRole('heading', { level: 1, name: knowledgeBaseName }).waitFor();
}

async function addAndDeleteDataSource(page) {
  log('Add data source');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Add data source' }).waitFor();
  await page.getByRole('button', { name: 'Additional configurations - optional' }).click();
  await page.getByRole('textbox', { name: 'Data source description' }).fill('Second source');
  const nameInput = page.getByRole('textbox', { name: 'Data source name' });
  if ((await nameInput.inputValue()) !== secondDataSourceName) {
    throw new Error(`Unexpected default data source name: ${await nameInput.inputValue()}`);
  }
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/`);
  await page.getByRole('button', { name: 'Add data source' }).click();
  await expectFlash(page, `Data source ${secondDataSourceName} added.`);
  await dataSourceRow(page, secondDataSourceName).waitFor();

  log('Delete data source');
  await page.getByRole('checkbox', { name: `Select ${secondDataSourceName}` }).check();
  await page.getByRole('button', { name: 'More data source actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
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
  await page.getByText('Available', { exact: true }).first().waitFor();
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
  const dialog = page.getByRole('dialog', { name: 'Delete Knowledge Base' });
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

async function createVectorKnowledgeBase(page) {
  log('Create Knowledge Base (KB) with vector store');
  await page.getByRole('button', { name: 'More Knowledge Base types' }).first().click();
  await page.getByRole('menuitem', { name: /Unstructured Vector Store KB/ }).click();
  await page.getByRole('heading', { name: 'Provide Knowledge Base details' }).waitFor();
  await expectTitle(page, 'Create Knowledge Base (KB) with vector store | Amazon Bedrock');
  await page.getByRole('textbox', { name: 'KB name' }).fill(vectorKnowledgeBaseName);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(vectorRoleName);
  await screenshot(page, 'vector-details');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/docs/`);
  await page.getByRole('button', { name: /^Chunking strategy/ }).click();
  await page.getByRole('option', { name: /Hierarchical chunking/ }).click();
  await page.getByRole('spinbutton', { name: 'Max parent token size' }).waitFor();
  await screenshot(page, 'vector-data-source');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: EMBEDDING_MODEL }).click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await screenshot(page, 'vector-storage');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  await page.getByText('Quick create vector store').waitFor();
  await screenshot(page, 'vector-review');
  await page.getByRole('button', { name: 'Create Knowledge Base' }).click();
  await page.waitForURL(KNOWLEDGE_BASE_ID_IN_URL);
  vectorKnowledgeBaseId = KNOWLEDGE_BASE_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await expectFlash(page, `Knowledge Base ${vectorKnowledgeBaseName} created.`);
  const { knowledgeBase } = await api(`/bedrock/knowledge-bases/${vectorKnowledgeBaseId}`);
  vectorStore = knowledgeBase.vectorStore;
  await page.getByText('Available', { exact: true }).first().waitFor();
}

async function syncVectorKnowledgeBase(page) {
  log('Sync into the vector index');
  const name = `${vectorKnowledgeBaseName}-data-source`;
  await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await dataSourceRow(page, name).getByText('Complete').waitFor();
  await screenshot(page, 'vector-knowledge-base');
  await page.getByRole('link', { name, exact: true }).click();
  await page
    .getByText('Hierarchical chunking (parent 1500, child 300, overlap 60 tokens)')
    .waitFor();
  await screenshot(page, 'vector-data-source-details');

  const { vectorBucketName, indexName } = vectorStore;
  await page.goBack();
  await page.getByRole('link', { name: `${vectorBucketName}/${indexName}` }).click();
  await page.getByRole('heading', { level: 1, name: indexName }).waitFor();
}

const testTitle = (name) => `Test Knowledge Base (KB): ${name}`;

async function testKnowledgeBase(page) {
  log('Test the Knowledge Base');
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases/${vectorKnowledgeBaseId}`,
    page.getByRole('heading', { level: 1, name: vectorKnowledgeBaseName }),
  );
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: testTitle(vectorKnowledgeBaseName) }).waitFor();
  await expectTitle(page, `Test | ${vectorKnowledgeBaseName} | Knowledge Base | Amazon Bedrock`);
  await screenshot(page, 'test-first-view');

  await page.getByRole('button', { name: 'Source chunks' }).click();
  await page.getByRole('button', { name: 'Search Type' }).click();
  await page.getByText('Only semantic search is available for this vector store').waitFor();
  await page.getByRole('button', { name: 'Metadata filters', exact: true }).click();
  await screenshot(page, 'test-knowledge-base-settings');

  const input = page.getByRole('textbox', { name: 'Write a prompt' });
  await page.getByRole('radio', { name: 'Standard retrieval only' }).check();
  await input.fill('Text about leave');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  await page.getByRole('button', { name: 'Source chunk 1' }).waitFor();
  await page
    .getByRole('link', { name: `s3://${bucketName}/docs/leave.txt` })
    .first()
    .waitFor();
  await page.getByText('Score', { exact: true }).first().waitFor();
  await screenshot(page, 'test-source-chunks');
  await page.getByRole('button', { name: 'Close details' }).click();

  await page.getByRole('radio', { name: 'Standard retrieval with answer generation' }).check();
  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog
    .getByRole('option', { name: /Nova Lite/ })
    .first()
    .click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await input.fill('Text about leave');
  await input.press('Enter');
  await page.getByText('No language model runs in this emulator.').waitFor();
  await page.getByRole('button', { name: '[1]' }).click();
  await page.getByText('Source 1', { exact: true }).waitFor();
  await screenshot(page, 'test-response');
  await page.keyboard.press('Escape');

  log('Shorten the response with a stop sequence');
  const stopSequence = page.getByRole('textbox', { name: 'Stop sequence' }).first();
  await stopSequence.fill('emulator');
  await stopSequence.press('Enter');
  await stopSequence.scrollIntoViewIfNeeded();
  await screenshot(page, 'test-generation-settings');
  await input.fill('Text about leave');
  await input.press('Enter');
  await page.getByText('No language model runs in this emulator', { exact: true }).waitFor();

  log('Show one pane only, then both in turn in a narrow window');
  await page.getByRole('button', { name: 'Hide configurations' }).click();
  await page.getByRole('button', { name: 'Show configurations' }).click();
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 420, height: 900 });
  await page.getByRole('button', { name: 'Show test' }).click();
  await input.waitFor();
  await screenshot(page, 'test-narrow');
  await page.getByRole('button', { name: 'Show configurations' }).click();
  await page.getByRole('radio', { name: 'Standard retrieval only' }).waitFor();
  await page.setViewportSize(viewport);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: vectorKnowledgeBaseName }).waitFor();
}

async function testWithAgent(page) {
  log('Test the managed Knowledge Base with an agent');
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases/${knowledgeBaseId}/test`,
    page.getByRole('heading', { level: 1, name: testTitle(knowledgeBaseName) }),
  );
  const input = page.getByRole('textbox', { name: 'Write a prompt' });
  await page.getByRole('heading', { name: 'Managed model' }).waitFor();
  await screenshot(page, 'test-agentic-first-view');
  await input.fill('Text about leave');
  await input.press('Enter');
  await page.getByText('No language model runs in this emulator.').waitFor();
  await page.getByRole('button', { name: '[1]' }).waitFor();
  await page.getByRole('button', { name: 'View source chunks' }).click();
  await page.getByRole('button', { name: 'Source chunk 1' }).waitFor();
  await screenshot(page, 'test-agentic-response');
  await page.getByRole('tab', { name: 'Trace details' }).click();
  await page.getByRole('button', { name: 'Expand all iterations' }).click();
  await page.getByText('Query 1: Text about leave').first().waitFor();
  await screenshot(page, 'test-agentic-trace');
  await page.getByRole('button', { name: 'Close details' }).click();

  await page.getByRole('radio', { name: /^Agentic retrieval only/ }).check();
  await page.getByRole('button', { name: 'Add Managed KB' }).click();
  const addDialog = page.getByRole('dialog', { name: /^Add Managed KB/ });
  await addDialog.getByRole('checkbox', { name: `Select ${knowledgeBaseName}` }).waitFor();
  await screenshot(page, 'test-add-managed-kb');
  await addDialog.getByRole('button', { name: 'Cancel' }).click();
  await input.fill('Text about leave');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Source chunk 1' }).waitFor();
  await screenshot(page, 'test-agentic-retrieval');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: knowledgeBaseName, exact: true }).waitFor();
}

async function editDataSource(page) {
  log('Edit data source');
  const name = `${vectorKnowledgeBaseName}-data-source`;
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases/${vectorKnowledgeBaseId}`,
    page.getByRole('heading', { level: 1, name: vectorKnowledgeBaseName }),
  );
  await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await page.getByRole('button', { name: 'More data source actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit data source' }).waitFor();
  await expectTitle(page, `Edit | ${name} | Knowledge Base | Amazon Bedrock`);
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/`);
  await page.getByRole('radio', { name: /^Foundation models as a parser/ }).check();
  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog
    .getByRole('option', { name: /Nova Lite/ })
    .first()
    .click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await screenshot(page, 'edit-data-source');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expectFlash(
    page,
    `Data source ${name} updated. Sync it to apply the change to its documents.`,
  );
  await page.getByText('Foundation models as a parser (Nova Lite)').waitFor();
  await page.getByText('Available', { exact: true }).waitFor();
  // The chunking can't be changed, and a save must not lose it
  await page
    .getByText('Hierarchical chunking (parent 1500, child 300, overlap 60 tokens)')
    .waitFor();
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await expectFlash(page, `Sync started for ${name}.`);
}

async function addDocuments(page) {
  log('Custom data source');
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases/${vectorKnowledgeBaseId}/data-sources/create`,
    page.getByRole('heading', { level: 1, name: 'Add data source' }),
  );
  await page.getByRole('radio', { name: 'Custom', exact: true }).check();
  await page.getByRole('textbox', { name: 'Data source name' }).fill(customDataSourceName);
  await screenshot(page, 'custom-data-source');
  await page.getByRole('button', { name: 'Add data source' }).click();
  await expectFlash(page, `Data source ${customDataSourceName} added.`);
  await page.getByRole('link', { name: customDataSourceName, exact: true }).click();
  await page
    .getByRole('heading', { level: 1, name: `Data source: ${customDataSourceName}` })
    .waitFor();
  await page.getByText('No document', { exact: true }).waitFor();

  log('Add documents directly');
  await page.getByRole('button', { name: 'Add documents' }).click();
  await page.getByRole('menuitem', { name: 'Add document directly' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add documents directly' }).waitFor();
  await page.getByRole('textbox', { name: 'Document identifier' }).fill('whales');
  await page.getByRole('radio', { name: /^Add document inline/ }).check();
  await page.getByRole('textbox', { name: 'Plain text' }).fill('Whales sing songs.');
  await page.getByRole('button', { name: 'Add document', exact: true }).click();
  await page.getByRole('textbox', { name: 'Document identifier' }).last().fill('dogs');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'dogs.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<p>Dogs</p>'),
  });
  await screenshot(page, 'add-documents');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expectFlash(page, '2 documents are being added.');
  const table = page.getByRole('table', { name: 'Documents' });
  const rowOf = (id) => table.getByRole('row').filter({ hasText: id });
  await rowOf('whales').getByText('INDEXED').waitFor();
  await rowOf('dogs').getByText('INDEXED').waitFor();

  log('Add S3 documents');
  await page.getByRole('button', { name: 'Add documents' }).click();
  await page.getByRole('menuitem', { name: 'Add S3 documents' }).click();
  await page.getByRole('textbox', { name: 'Document identifier' }).fill('leave');
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/docs/leave.txt`);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expectFlash(page, '1 document is being added.');
  await rowOf('leave').getByText('INDEXED').waitFor();
  await screenshot(page, 'documents');

  log('Find and delete a document');
  const dataSourceUrl = page.url();
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases/${vectorKnowledgeBaseId}/test`,
    page.getByRole('heading', { level: 1, name: testTitle(vectorKnowledgeBaseName) }),
  );
  await page.getByRole('radio', { name: 'Standard retrieval only' }).check();
  await page.getByRole('textbox', { name: 'Write a prompt' }).fill('whales sing songs');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByRole('listitem').filter({ hasText: 'Whales sing songs.' }).first().waitFor();
  await openPage(page, dataSourceUrl, page.getByRole('checkbox', { name: 'Select whales' }));
  await page.getByRole('checkbox', { name: 'Select whales' }).check();
  await page.getByRole('button', { name: 'Delete document' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete document' });
  await dialog.getByRole('textbox').fill('delete');
  await screenshot(page, 'delete-document');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Deleting document whales.');
  await rowOf('whales').waitFor({ state: 'detached' });
}

async function openSearchKnowledgeBase(page) {
  log('Create a KB on an OpenSearch Serverless collection that does not exist');
  await openPage(
    page,
    `${BASE_URL}/bedrock/knowledge-bases/create-knowledge-base-vector-store`,
    page.getByRole('textbox', { name: 'KB name' }),
  );
  await page.getByRole('textbox', { name: 'KB name' }).fill(openSearchKnowledgeBaseName);
  await page.getByRole('radio', { name: 'Use an existing service role' }).check();
  await page.getByRole('button', { name: /Choose a service role/ }).click();
  await page.getByRole('option', { name: new RegExp(`${vectorRoleName}`) }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/docs/`);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: EMBEDDING_MODEL }).click();
  await dialog.getByRole('button', { name: 'Apply' }).click();

  await page.getByRole('radio', { name: /Use an existing vector store/ }).check();
  await page.getByRole('button', { name: /^Vector store type.*Amazon S3 Vectors/ }).click();
  await page.getByRole('option', { name: /Amazon OpenSearch Serverless/ }).click();
  const fields = {
    'Collection ARN': MISSING_COLLECTION_ARN,
    'Vector index name': 'docs-index',
    'Vector field name': 'embeddings',
    'Text field name': 'text',
    'Bedrock-managed metadata field name': 'bedrock-metadata',
  };
  for (const [name, value] of Object.entries(fields)) {
    await page.getByRole('textbox', { name, exact: true }).fill(value);
  }
  await page.getByRole('button', { name: 'AWS CLI commands' }).click();
  await page
    .getByText(/create-index --id lcmissing0collection --index-name 'docs-index'/)
    .waitFor();
  await screenshot(page, 'opensearch-storage');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Create Knowledge Base' }).click();
  await page.waitForURL(KNOWLEDGE_BASE_ID_IN_URL);
  openSearchKnowledgeBaseId = KNOWLEDGE_BASE_ID_IN_URL.exec(page.url())?.[1] ?? '';
  await page.getByText(MISSING_COLLECTION_ARN).waitFor();

  const name = `${openSearchKnowledgeBaseName}-data-source`;
  await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await page.getByText('Files failed in the last sync').first().waitFor();
  await page
    .getByText(/could not be written to the vector store/)
    .first()
    .waitFor();
  await screenshot(page, 'opensearch-failed-files');
}

async function deleteVectorKnowledgeBase() {
  if (vectorKnowledgeBaseId) {
    const knowledgeBasePath = `${API_URL}/bedrock/knowledge-bases/${vectorKnowledgeBaseId}`;
    await fetch(knowledgeBasePath, { method: 'DELETE' });
    log(`Cleaned up ${vectorKnowledgeBaseId}`);
  }
  if (vectorStore) {
    const { vectorBucketName, indexName } = vectorStore;
    const bucketPath = `/s3/vector-buckets/${vectorBucketName}`;
    await api(`${bucketPath}/indexes/${indexName}`, { method: 'DELETE' });
    await api(bucketPath, { method: 'DELETE' });
    log(`Deleted vector bucket ${vectorBucketName}`);
  }
}

async function cleanUp() {
  if (openSearchKnowledgeBaseId) {
    const knowledgeBasePath = `${API_URL}/bedrock/knowledge-bases/${openSearchKnowledgeBaseId}`;
    await fetch(knowledgeBasePath, { method: 'DELETE' });
    log(`Cleaned up ${openSearchKnowledgeBaseId}`);
  }
  if (knowledgeBaseId) {
    await fetch(`${API_URL}/bedrock/knowledge-bases/${knowledgeBaseId}`, { method: 'DELETE' });
    log(`Cleaned up ${knowledgeBaseId}`);
  }
  await deleteVectorKnowledgeBase();
  const roles = await fetch(`${API_URL}/iam/roles`).then((response) => response.json());
  for (const role of roles.roles ?? []) {
    const name = role.name ?? role.roleName ?? role.RoleName;
    if (name === roleName || name === vectorRoleName) {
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
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await listPage(page);
    await createKnowledgeBase(page);
    await syncDataSource(page);
    await testWithAgent(page);
    await addAndDeleteDataSource(page);
    await editKnowledgeBase(page);
    await editTags(page);
    await deleteFromList(page);
    await createVectorKnowledgeBase(page);
    await syncVectorKnowledgeBase(page);
    await testKnowledgeBase(page);
    await editDataSource(page);
    await addDocuments(page);
    await openSearchKnowledgeBase(page);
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
