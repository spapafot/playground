// Browser smoke test for the AgentCore identity-memory area: Outbound Auth (add, edit and delete an
// OAuth client; switch the token vault key and back), Memory (create with strategies, edit the
// strategies, delete), Knowledge Bases (KB) (the list) and Evaluations (create a batch evaluation
// and watch it complete, stop another one, delete both). Needs the API, the web dev server and the
// emulator running. Everything it creates is deleted at the end.
// Usage: node scripts/smoke/agentcore-identity-memory.mjs [screenshot directory]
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
const AGENTCORE_API = `${API_URL}/bedrock-agentcore`;
const STEP_TIMEOUT_MS = 20_000;
const EVALUATION_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 500;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const MEMORY_ID_IN_URL = /\/bedrock-agentcore\/memory\/([^/?]+)$/;
const EVALUATION_ID_IN_URL = /\/bedrock-agentcore\/evaluations\/batch-evaluations\/([^/?]+)$/;
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';
/** Not "Memory details" or "Memory records", which are headings of the details page. */
const MEMORY_LIST_HEADING = /^Memory( \(\d+\))?$/;
const SEMANTIC_NAMESPACE = '/strategies/{memoryStrategyId}/actors/{actorId}';

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'agentcore-identity-memory');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
// OAuth client names allow hyphens; memory and batch evaluation names only underscores
const clientName = `lc-agentcore-identity-memory-smoke-${suffix}`;
const apiKeyName = `lc-agentcore-key-smoke-${suffix}`;
const identityName = `lc-agentcore-identity-smoke-${suffix}`;
const memoryName = `lc_agentcore_identity_memory_m${suffix}`;
const evaluationName = `lc_agentcore_identity_memory_e${suffix}`;
const stopEvaluationName = `lc_agentcore_identity_memory_s${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let clientCreated = false;
let memoryId = '';
let tokenVaultChanged = false;
const evaluationIds = [];

function log(message) {
  console.log(`[agentcore-identity-memory smoke] ${message}`);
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
  const response = await fetch(`${AGENTCORE_API}${apiPath}`, init);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

function jsonInit(method, body) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    for (const warmUpPath of [
      '/bedrock-agentcore/outbound-auth',
      '/bedrock-agentcore/outbound-auth/oauth-clients/create',
      '/bedrock-agentcore/outbound-auth/api-keys/create',
      '/bedrock-agentcore/outbound-auth/workload-identities/create',
      '/bedrock-agentcore/memory',
      '/bedrock-agentcore/memory/create',
      '/bedrock-agentcore/knowledge-bases',
      '/bedrock-agentcore/evaluations',
      '/bedrock-agentcore/evaluations/batch-evaluations/create',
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

async function waitForResourcePage(page, pattern) {
  await page.waitForURL((url) => {
    const id = pattern.exec(url.pathname)?.[1];
    return id !== undefined && id !== 'create';
  });
  return decodeURIComponent(pattern.exec(new URL(page.url()).pathname)?.[1] ?? '');
}

async function confirmTypedDelete(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function waitForApi(apiPath, done, timeoutMs = STEP_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const response = await fetch(`${AGENTCORE_API}${apiPath}`);
    const body = response.status === 200 ? await response.json() : null;
    if (done(body, response.status)) return body;
    if (Date.now() > deadline) throw new Error(`${apiPath} did not reach the expected state.`);
    await sleep(POLL_INTERVAL_MS);
  }
}

async function outboundAuth(page) {
  log('Outbound Auth: list and token vault');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/outbound-auth`,
    page.getByRole('heading', { level: 2, name: /^KMS key \(Token vault\)/ }),
  );
  await expectTitle(page, 'Outbound Auth | Amazon Bedrock AgentCore');
  await page.getByText('AWS managed key').waitFor();
  await screenshot(page, 'outbound-auth');

  log('Add OAuth client (custom provider with a discovery URL)');
  await page.getByRole('button', { name: 'Add Outbound Auth' }).first().click();
  await page.getByRole('menuitem', { name: 'OAuth client' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add OAuth client' }).waitFor();
  await page.getByPlaceholder('Enter a name').fill(clientName);
  await page.getByRole('button', { name: /Provider/ }).click();
  await page.getByRole('option', { name: 'Custom provider' }).click();
  await page.getByPlaceholder('Enter the client ID').fill('lc-smoke-client');
  await page.getByPlaceholder('Enter the client secret').fill('lc-smoke-secret');
  await page
    .getByPlaceholder('https://<issuer>/.well-known/openid-configuration')
    .fill('https://idp.example.com/.well-known/openid-configuration');
  await screenshot(page, 'oauth-client-add');
  await page.getByRole('button', { name: 'Add OAuth client', exact: true }).click();
  await page.waitForURL((url) => url.pathname.endsWith(`/oauth-clients/${clientName}`));
  clientCreated = true;
  await expectFlash(page, `OAuth client ${clientName} added.`);
  await page.getByText('lc-smoke-client').waitFor();
  await page.getByText('Custom provider').waitFor();
  if ((await page.getByText('lc-smoke-secret').count()) > 0) {
    throw new Error('The details page shows the client secret.');
  }
  await screenshot(page, 'oauth-client-details');

  log('Edit the OAuth client');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${clientName}` }).waitFor();
  await page.getByPlaceholder('Enter the client ID').fill('lc-smoke-client-2');
  await page.getByPlaceholder('Enter the client secret').fill('lc-smoke-secret-2');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `OAuth client ${clientName} updated.`);
  await page.getByText('lc-smoke-client-2').waitFor();
  const { credentialProvider } = await api(`/oauth2-credential-providers/${clientName}`);
  if (
    credentialProvider.clientId !== 'lc-smoke-client-2' ||
    credentialProvider.vendor !== 'CustomOauth2'
  ) {
    throw new Error(`Unexpected OAuth client: ${JSON.stringify(credentialProvider)}`);
  }

  log('Switch the token vault to a customer managed key and back');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/outbound-auth`,
    page.getByRole('link', { name: clientName, exact: true }),
  );
  const tokenVaultEdit = page.getByRole('button', { name: 'Edit', exact: true }).last();
  await tokenVaultEdit.click();
  let dialog = page.getByRole('dialog', { name: 'Edit KMS key (Token vault)' });
  await dialog.getByRole('radio', { name: /Use a customer managed key/ }).check();
  await dialog.getByRole('textbox').fill(KMS_KEY_ARN);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  tokenVaultChanged = true;
  await expectFlash(page, 'Token vault KMS key updated.');
  await page.getByText('Customer managed key').waitFor();
  await screenshot(page, 'token-vault-customer-key');
  await tokenVaultEdit.click();
  dialog = page.getByRole('dialog', { name: 'Edit KMS key (Token vault)' });
  await dialog.getByRole('radio', { name: /Use an AWS managed key/ }).check();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  // The dialog has the same words in a label, so it has to be gone first
  await dialog.waitFor({ state: 'detached' });
  await page.getByText('AWS managed key', { exact: true }).waitFor();
  const { tokenVault } = await api('/token-vault');
  if (tokenVault.keyType !== 'ServiceManagedKey') {
    throw new Error(`The token vault kept ${tokenVault.keyType}.`);
  }
  tokenVaultChanged = false;

  log('Delete the OAuth client from the list');
  await page.getByRole('radio', { name: `Select ${clientName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${clientName}?`);
  await expectFlash(page, `OAuth client ${clientName} deleted.`);
  await page.getByRole('link', { name: clientName, exact: true }).waitFor({ state: 'detached' });
  const response = await fetch(`${AGENTCORE_API}/oauth2-credential-providers/${clientName}`);
  if (response.status !== 404)
    throw new Error(`The OAuth client still answers ${response.status}.`);
  clientCreated = false;
}

async function apiKeys(page) {
  log('Add an API key, replace it and delete it');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/outbound-auth`,
    page.getByRole('heading', { level: 2, name: /^Workload identities/ }),
  );
  await page.getByRole('button', { name: 'Add Outbound Auth' }).first().click();
  await page.getByRole('menuitem', { name: 'API key' }).click();
  await page.getByPlaceholder('Enter a name').fill(apiKeyName);
  await page.getByPlaceholder('Enter the API key').fill('lc-smoke-key');
  await screenshot(page, 'api-key-add');
  await page.getByRole('button', { name: 'Add API key', exact: true }).click();
  await expectFlash(page, `API key ${apiKeyName} added.`);
  await page.getByText('API key secret ARN', { exact: true }).waitFor();
  await screenshot(page, 'api-key-details');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${apiKeyName}` }).waitFor();
  await page.getByPlaceholder('Enter the API key').fill('lc-smoke-key-2');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `API key ${apiKeyName} updated.`);
  // The message comes a moment before the form with the typed key goes
  await page.getByRole('heading', { level: 1, name: apiKeyName, exact: true }).waitFor();
  if ((await page.content()).includes('lc-smoke-key')) throw new Error('The page holds the key.');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, 'Delete API key');
  await expectFlash(page, `API key ${apiKeyName} was deleted.`);
}

async function workloadIdentities(page) {
  log('Create a workload identity, change its return URLs and delete it');
  await page.getByRole('button', { name: 'Create workload identity' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create workload identity' }).waitFor();
  await page.getByPlaceholder('Enter a name').fill(identityName);
  await page.getByPlaceholder('https://example.com/callback').fill('https://a.example.com/cb');
  await screenshot(page, 'workload-identity-create');
  await page.getByRole('button', { name: 'Create workload identity' }).click();
  await expectFlash(page, `Workload identity ${identityName} created.`);
  await page.getByText('https://a.example.com/cb', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit workload identity' });
  await dialog.getByRole('textbox').fill('https://a.example.com/cb\nhttps://b.example.com/cb');
  await screenshot(page, 'workload-identity-edit');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('https://b.example.com/cb', { exact: true }).waitFor();
  await screenshot(page, 'workload-identity-details');
  await page.getByRole('link', { name: 'Outbound Auth', exact: true }).first().click();
  // The list also holds the identities of agents, so the new one can be on a later page
  await page.getByPlaceholder('Find workload identities').fill(identityName);
  await page.getByRole('radio', { name: `Select ${identityName}` }).check();
  await screenshot(page, 'workload-identities');
  await page.getByRole('button', { name: 'Delete workload identity' }).click();
  await confirmTypedDelete(page, 'Delete workload identity');
  await expectFlash(page, `Workload identity ${identityName} was deleted.`);
}

async function memoryContents(page) {
  log('Events: create one');
  await page.getByRole('tab', { name: 'Events' }).click();
  await page.getByText('No events', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Create event' }).first().click();
  const eventDialog = page.getByRole('dialog', { name: 'Create event' });
  await eventDialog.getByRole('textbox', { name: /^Actor ID/ }).fill('user-1');
  await eventDialog.getByRole('textbox', { name: /^Message/ }).fill('I like green tea');
  await screenshot(page, 'memory-create-event');
  await eventDialog.getByRole('button', { name: 'Create event' }).click();
  await page.getByRole('row', { name: /User: I like green tea/ }).waitFor();
  await screenshot(page, 'memory-events');

  log('Memory records: the strategy makes one from the event');
  await waitForApi(`/memories/${memoryId}/records`, (body) => body?.records.length === 1);
  await page.getByRole('tab', { name: 'Memory records' }).click();
  // Older releases of the emulator put a note and the role before the message
  await page.getByRole('row', { name: /I like green tea.*\/user-1\// }).waitFor();

  log('Memory records: create, change, search and delete one');
  await page.getByRole('button', { name: 'Create memory record' }).click();
  const recordDialog = page.getByRole('dialog', { name: 'Create memory record' });
  await recordDialog.getByRole('textbox', { name: /^Content/ }).fill('The user lives in Athens');
  await recordDialog.getByRole('textbox', { name: /^Namespace/ }).fill('/users/1/');
  await recordDialog.getByRole('button', { name: 'Create memory record' }).click();
  await expectFlash(page, /^Memory record .* was created\.$/);
  await page
    .getByRole('row', { name: /lives in Athens/ })
    .getByRole('radio')
    .check();
  await page.getByRole('button', { name: 'Edit', exact: true }).last().click();
  const editDialog = page.getByRole('dialog', { name: 'Edit memory record' });
  await editDialog.getByRole('textbox', { name: 'Content' }).fill('The user lives in Patras');
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, /^Memory record .* was updated\.$/);
  await page.getByRole('textbox', { name: /^Search query/ }).fill('patras weather');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const found = page.getByRole('row', { name: /lives in Patras/ });
  await found.getByText('0.50').waitFor();
  await screenshot(page, 'memory-records');
  await found.getByRole('radio').check();
  await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
  await confirmTypedDelete(page, 'Delete memory record');
  await expectFlash(page, /^Memory record .* was deleted\.$/);
}

async function memory(page) {
  log('Memory: create with two strategies');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/memory`,
    page.getByRole('heading', { level: 2, name: MEMORY_LIST_HEADING }),
  );
  await expectTitle(page, 'Memory | Amazon Bedrock AgentCore');
  await screenshot(page, 'memory');
  await page.getByRole('button', { name: 'Create memory' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create memory' }).waitFor();
  await page.getByPlaceholder('Enter a memory name').fill(memoryName);
  await page.getByPlaceholder('Enter a description').fill('Playground smoke test');
  await page.getByRole('spinbutton', { name: 'Event expiration in days' }).fill('30');
  await page.getByRole('button', { name: 'Add strategy' }).click();
  await page.getByRole('button', { name: 'Add strategy' }).click();
  await page
    .getByRole('button', { name: /Strategy type/ })
    .nth(1)
    .click();
  await page.getByRole('option', { name: 'Summarization' }).click();
  await screenshot(page, 'memory-create');
  await page.getByRole('button', { name: 'Create memory', exact: true }).click();
  memoryId = await waitForResourcePage(page, MEMORY_ID_IN_URL);
  await expectFlash(page, `Memory ${memoryName} is being created.`);
  await page.getByRole('heading', { level: 1, name: memoryName }).waitFor();
  await page.getByText('Active', { exact: true }).first().waitFor();
  const created = (await api(`/memories/${memoryId}`)).memory;
  const types = created.strategies.map((strategy) => strategy.type).sort();
  if (created.eventExpiryDays !== 30 || types.join() !== 'SEMANTIC,SUMMARIZATION') {
    throw new Error(`Unexpected memory: ${JSON.stringify(created)}`);
  }
  if (!created.strategies.some((strategy) => strategy.namespaces.includes(SEMANTIC_NAMESPACE))) {
    throw new Error('The semantic strategy lost its default namespace.');
  }
  await screenshot(page, 'memory-details');

  log('Edit: remove the summary strategy, change the expiry');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${memoryName}` }).waitFor();
  await page.getByRole('spinbutton', { name: 'Event expiration in days' }).fill('60');
  await page.getByRole('button', { name: 'Remove', exact: true }).nth(1).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Memory ${memoryName} is being updated.`);
  const updated = await waitForApi(
    `/memories/${memoryId}`,
    (body) => body?.memory.status === 'ACTIVE' && body.memory.strategies.length === 1,
  );
  if (updated.memory.eventExpiryDays !== 60 || updated.memory.strategies[0].type !== 'SEMANTIC') {
    throw new Error(`Unexpected update: ${JSON.stringify(updated.memory)}`);
  }
  await page.getByText('SummaryMemory', { exact: true }).waitFor({ state: 'detached' });

  await memoryContents(page);

  log('Delete the memory');
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  await confirmTypedDelete(page, `Delete ${memoryName}?`);
  await expectFlash(page, `Memory ${memoryName} deleted.`);
  await page.getByRole('heading', { level: 2, name: MEMORY_LIST_HEADING }).waitFor();
  await waitForApi(`/memories/${memoryId}`, (_body, status) => status === 404);
  await page.getByRole('link', { name: memoryId, exact: true }).waitFor({ state: 'detached' });
  memoryId = '';
}

async function knowledgeBases(page) {
  log('Knowledge Bases (KB): the Bedrock knowledge bases');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/knowledge-bases`,
    page.getByRole('heading', { level: 2, name: /^Knowledge Bases \(KB\)/ }),
  );
  await expectTitle(page, 'Knowledge Bases (KB) | Amazon Bedrock AgentCore');
  const expected = (await (await fetch(`${API_URL}/bedrock/knowledge-bases`)).json())
    .knowledgeBases;
  for (const knowledgeBase of expected.slice(0, 3)) {
    await page.getByRole('link', { name: knowledgeBase.name, exact: true }).waitFor();
  }
  await screenshot(page, 'knowledge-bases');
}

async function evaluations(page) {
  log('Evaluations: create a batch evaluation');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/evaluations`,
    page.getByRole('tab', { name: 'Batch evaluation' }),
  );
  await expectTitle(page, 'Evaluations | Amazon Bedrock AgentCore');
  await screenshot(page, 'evaluations');
  await page.getByRole('button', { name: 'Create batch evaluation' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create batch evaluation' }).waitFor();
  await page.getByPlaceholder('Enter a name').fill(evaluationName);
  await page.getByPlaceholder('Enter a description').fill('Playground smoke test');
  await page.getByRole('button', { name: /Choose evaluators/ }).click();
  await page.getByRole('option', { name: /Builtin\.Helpfulness/ }).click();
  await page.getByRole('option', { name: /Builtin\.Correctness/ }).click();
  await page.keyboard.press('Escape');
  await page.getByPlaceholder('<agent name>.DEFAULT').fill('lc_agent.DEFAULT');
  await page
    .getByPlaceholder('/aws/bedrock-agentcore/runtimes/<runtime id>')
    .fill('/aws/bedrock-agentcore/runtimes/lc');
  await screenshot(page, 'evaluation-create');
  await page.getByRole('button', { name: 'Create batch evaluation', exact: true }).click();
  const evaluationId = await waitForResourcePage(page, EVALUATION_ID_IN_URL);
  evaluationIds.push(evaluationId);
  await expectFlash(page, `Batch evaluation ${evaluationName} started.`);
  await page.getByRole('heading', { level: 1, name: evaluationName }).waitFor();
  log('Waiting for the evaluation to complete (the page refreshes by itself)');
  await page.getByText('Completed', { exact: true }).waitFor({ timeout: EVALUATION_TIMEOUT_MS });
  const { batchEvaluation } = await api(`/batch-evaluations/${evaluationId}`);
  if (
    batchEvaluation.evaluatorIds.length !== 2 ||
    batchEvaluation.dataSource.serviceNames[0] !== 'lc_agent.DEFAULT'
  ) {
    throw new Error(`Unexpected evaluation: ${JSON.stringify(batchEvaluation)}`);
  }
  await screenshot(page, 'evaluation-details');

  log('Stop another evaluation from its page');
  const { batchEvaluation: toStop } = await api(
    '/batch-evaluations',
    jsonInit('POST', {
      name: stopEvaluationName,
      evaluatorIds: ['Builtin.Helpfulness'],
      serviceNames: ['lc_agent.DEFAULT'],
      logGroupNamePrefixes: ['/aws/bedrock-agentcore/'],
    }),
  );
  evaluationIds.push(toStop.id);
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/evaluations/batch-evaluations/${encodeURIComponent(toStop.id)}`,
    page.getByRole('button', { name: 'Stop', exact: true }),
  );
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expectFlash(page, `Stopping batch evaluation ${stopEvaluationName}.`);
  await page.getByText('Stopped', { exact: true }).waitFor({ timeout: EVALUATION_TIMEOUT_MS });

  log('Delete the stopped evaluation from its page and the completed one from the list');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${stopEvaluationName}?`);
  await expectFlash(page, `Batch evaluation ${stopEvaluationName} deleted.`);
  await page.getByRole('link', { name: evaluationName, exact: true }).waitFor();
  await page.getByRole('checkbox', { name: `Select ${evaluationName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${evaluationName}?`);
  await expectFlash(page, `Batch evaluation ${evaluationName} deleted.`);
  for (const id of evaluationIds) {
    await waitForApi(`/batch-evaluations/${id}`, (_body, status) => status === 404);
  }
  evaluationIds.length = 0;
  await screenshot(page, 'evaluations-after-delete');
}

async function cleanUp() {
  // Both deletes also answer 204 or 404 when a step has already deleted the resource
  await fetch(`${AGENTCORE_API}/api-key-credential-providers/${apiKeyName}`, { method: 'DELETE' });
  await fetch(`${AGENTCORE_API}/workload-identities/${identityName}`, { method: 'DELETE' });
  if (clientCreated) {
    await fetch(`${AGENTCORE_API}/oauth2-credential-providers/${clientName}`, { method: 'DELETE' });
    log(`Cleaned up OAuth client ${clientName}`);
  }
  if (tokenVaultChanged) {
    await fetch(`${AGENTCORE_API}/token-vault`, jsonInit('PUT', { keyType: 'ServiceManagedKey' }));
    log('Reset the token vault key');
  }
  if (memoryId) {
    await fetch(`${AGENTCORE_API}/memories/${memoryId}`, { method: 'DELETE' });
    log(`Cleaned up memory ${memoryId}`);
  }
  for (const id of evaluationIds) {
    await fetch(`${AGENTCORE_API}/batch-evaluations/${id}/stop`, { method: 'POST' });
    await waitForApi(
      `/batch-evaluations/${id}`,
      (body, status) =>
        status === 404 ||
        ['COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'STOPPED'].includes(
          body?.batchEvaluation.status,
        ),
      EVALUATION_TIMEOUT_MS,
    ).catch(() => {});
    await fetch(`${AGENTCORE_API}/batch-evaluations/${id}`, { method: 'DELETE' });
    log(`Cleaned up batch evaluation ${id}`);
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
    await outboundAuth(page);
    await apiKeys(page);
    await workloadIdentities(page);
    await memory(page);
    await knowledgeBases(page);
    await evaluations(page);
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
  console.error(`[agentcore-identity-memory smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
