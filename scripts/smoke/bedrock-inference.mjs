// Browser smoke test for the Bedrock inference area: inference profiles (system list, create an
// application profile, tags, delete), prompt routers (configure, delete, default cards),
// Provisioned Throughput (purchase, details, delete) and batch inference (create a job with a new
// service role, watch it complete, stop another job). Needs the
// API, the web dev server and the emulator running. Everything it creates is deleted at the end,
// except the batch jobs: Bedrock has no delete for them, so they stay listed until the emulator
// restarts (they carry the lc-bedrock-inference- prefix).
// Usage: node scripts/smoke/bedrock-inference.mjs [screenshot directory]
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
const JOB_TIMEOUT_MS = 60_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const PROFILE_ID_IN_URL = /\/bedrock\/inference-profiles\/([^/?]+)$/;
const ROUTER_ARN_IN_URL = /\/bedrock\/prompt-routers\/([^/?]+)$/;
const JOB_ID_IN_URL = /\/bedrock\/batch-inference\/([^/?]+)$/;
/** Five steps of 5 make a response quality difference of 25%. */
const QUALITY_DIFFERENCE_STEPS = 5;
const HAIKU_4_5_ID = 'anthropic.claude-haiku-4-5-20251001-v1:0';
const INPUT_KEY = 'in/records.jsonl';
const INPUT_RECORDS = [1, 2]
  .map((index) =>
    JSON.stringify({
      recordId: `r${index}`,
      modelInput: {
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 20,
        messages: [{ role: 'user', content: [{ type: 'text', text: `Question ${index}` }] }],
      },
    }),
  )
  .join('\n');

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-inference');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = 'lc-bedrock-inference-smoke';
const profileName = `${prefix}-${suffix}`;
const routerName = `${prefix}-${suffix}`;
const throughputName = `${prefix}-${suffix}`;
const jobName = `${prefix}-${suffix}`;
const stopJobName = `${prefix}-stop-${suffix}`;
const bucketName = `${prefix}-${suffix}`;
const roleName = `${prefix}-role-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let profileId = '';
let routerArn = '';
let throughputArn = '';
let bucketCreated = false;
let roleCreated = false;

function log(message) {
  console.log(`[bedrock-inference smoke] ${message}`);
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
      '/bedrock/inference-profiles',
      '/bedrock/inference-profiles/create',
      '/bedrock/prompt-routers',
      '/bedrock/prompt-routers/create',
      '/bedrock/batch-inference',
      '/bedrock/batch-inference/create',
      '/bedrock/provisioned-throughput',
      '/bedrock/provisioned-throughput/purchase',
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

async function expectTitle(page, expectedPrefix) {
  const title = await page.title();
  if (!title.startsWith(expectedPrefix)) throw new Error(`Unexpected document title: ${title}`);
}

/** Waits until the form has moved on to the new resource's page and returns its id. */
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

/** The shared "Select model" modal: provider, then model, then the inference option. */
async function selectModel(page, provider, model, inference) {
  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: provider, exact: true }).click();
  await dialog
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: model, exact: true })
    .click();
  if (inference) {
    await dialog.getByRole('button', { name: /^3. Inference/ }).click();
    await dialog.getByRole('option', { name: new RegExp(`^${inference}`) }).click();
  }
  await dialog.getByRole('button', { name: 'Apply' }).click();
}

async function prepareData() {
  log(`Creating bucket ${bucketName} with ${INPUT_KEY}`);
  await api('/s3/buckets', jsonInit('POST', { name: bucketName }));
  bucketCreated = true;
  const upload = await fetch(
    `${API_URL}/s3/buckets/${bucketName}/object?key=${encodeURIComponent(INPUT_KEY)}`,
    { method: 'PUT', headers: { 'Content-Type': 'application/jsonl' }, body: INPUT_RECORDS },
  );
  if (!upload.ok) throw new Error(`Upload answered ${upload.status}`);
}

async function inferenceProfiles(page) {
  log('Inference profiles: system-defined list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/inference-profiles`,
    page.getByRole('link', { name: 'US Anthropic Claude 3 Haiku', exact: true }),
  );
  await expectTitle(page, 'Cross-region inference | Amazon Bedrock');
  await page.getByText('US West (Oregon) us-west-2').first().waitFor();
  await screenshot(page, 'profiles-system');

  log('Create application inference profile');
  await page.getByRole('tab', { name: 'Application' }).click();
  await page.getByRole('button', { name: 'Create inference profile' }).first().click();
  await page
    .getByRole('heading', { level: 1, name: 'Create application inference profile' })
    .waitFor();
  await page.getByPlaceholder('Enter name').fill(profileName);
  await page.getByPlaceholder('Enter description').fill('Playground smoke test');
  await selectModel(page, 'Amazon', 'Nova Pro', 'US Nova Pro');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('team');
  await page.getByPlaceholder('Enter value').fill('lc');
  await screenshot(page, 'profile-create');
  await page
    .getByRole('button', { name: 'Create application inference profile', exact: true })
    .click();
  profileId = await waitForResourcePage(page, PROFILE_ID_IN_URL);
  await expectFlash(page, `Inference profile ${profileName} created.`);
  await page.getByRole('heading', { level: 1, name: profileName }).waitFor();
  const { inferenceProfile } = await api(`/bedrock/inference-profiles/${profileId}`);
  if (!inferenceProfile.models.some((model) => model.modelId === 'amazon.nova-pro-v1:0')) {
    throw new Error(`Unexpected models: ${JSON.stringify(inferenceProfile.models)}`);
  }

  log('Manage tags');
  await page.getByRole('rowheader', { name: 'team' }).waitFor();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const tagsDialog = page.getByRole('dialog', { name: 'Manage tags' });
  await tagsDialog.getByRole('button', { name: 'Add new tag' }).click();
  await tagsDialog.getByPlaceholder('Enter key').nth(1).fill('env');
  await tagsDialog.getByPlaceholder('Enter value').nth(1).fill('smoke');
  await tagsDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Tags of the inference profile updated.');
  await page.getByRole('rowheader', { name: 'env' }).waitFor();
  const { tags } = await api(`/bedrock/inference-profiles/${profileId}/tags`);
  if (tags.team !== 'lc' || tags.env !== 'smoke') {
    throw new Error(`Unexpected tags: ${JSON.stringify(tags)}`);
  }
  await screenshot(page, 'profile-detail');

  log('Delete the application profile');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete ${profileName}?`);
  await expectFlash(page, `Inference profile ${profileName} deleted.`);
  await page.getByRole('tab', { name: 'Application', selected: true }).waitFor();
  const response = await fetch(`${API_URL}/bedrock/inference-profiles/${profileId}`);
  if (response.status !== 404) throw new Error(`The profile still answers ${response.status}.`);
  profileId = '';
  await screenshot(page, 'profiles-application');
}

async function promptRouters(page) {
  log('Prompt routers: default cards');
  await openPage(
    page,
    `${BASE_URL}/bedrock/prompt-routers?tab=default`,
    page.getByRole('link', { name: 'Anthropic Prompt Router', exact: true }),
  );
  await expectTitle(page, 'Prompt Routers | Amazon Bedrock');
  await page.getByRole('link', { name: 'Meta Prompt Router', exact: true }).waitFor();
  await screenshot(page, 'routers-default');

  log('Configure prompt router');
  await page.getByRole('tab', { name: 'Configured' }).click();
  await page.getByRole('button', { name: 'Configure prompt router' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Configure prompt router' }).waitFor();
  await page.getByPlaceholder('Enter a router name').fill(routerName);
  await page.getByRole('button', { name: /Model 1/ }).click();
  await page.getByRole('option', { name: /US Anthropic Claude 3 Haiku/ }).click();
  await page.getByRole('button', { name: /Model 2/ }).click();
  if ((await page.getByRole('option', { name: /US Nova/ }).count()) > 0) {
    throw new Error('Model 2 offers a model of another family.');
  }
  await page
    .getByRole('option', { name: /us\.anthropic\.claude-3-5-sonnet-20240620-v1:0/ })
    .click();
  await page.getByRole('button', { name: /Fallback model/ }).click();
  await page.getByRole('option', { name: /US Anthropic Claude 3\.5 Sonnet/ }).click();
  // Cloudscape hides the range input under its own track: move the thumb with the keyboard
  await page.getByRole('slider', { name: 'Response quality difference' }).focus();
  for (let step = 0; step < QUALITY_DIFFERENCE_STEPS; step += 1) {
    await page.keyboard.press('ArrowRight');
  }
  await screenshot(page, 'router-configure');
  await page.getByRole('button', { name: 'Configure prompt router', exact: true }).click();
  routerArn = await waitForResourcePage(page, ROUTER_ARN_IN_URL);
  await expectFlash(page, `Prompt router ${routerName} configured.`);
  await page.getByRole('heading', { level: 1, name: routerName }).waitFor();
  await page.getByText('25%').waitFor();
  const { promptRouter } = await api(`/bedrock/prompt-routers/${encodeURIComponent(routerArn)}`);
  if (promptRouter.responseQualityDifference !== 25 || promptRouter.modelArns.length !== 2) {
    throw new Error(`Unexpected router: ${JSON.stringify(promptRouter)}`);
  }
  await screenshot(page, 'router-detail');

  log('Delete the router from the Configured list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/prompt-routers?tab=configured`,
    page.getByRole('link', { name: routerName, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${routerName}` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await confirmTypedDelete(page, `Delete ${routerName}?`);
  await expectFlash(page, `Prompt router ${routerName} deleted.`);
  await page.getByRole('link', { name: routerName, exact: true }).waitFor({ state: 'detached' });
  routerArn = '';
}

async function provisionedThroughput(page) {
  log('Purchase Provisioned Throughput');
  await openPage(
    page,
    `${BASE_URL}/bedrock/provisioned-throughput`,
    page.getByRole('heading', { level: 1, name: 'Provisioned Throughput' }),
  );
  await expectTitle(page, 'Provisioned Throughput | Amazon Bedrock');
  await page.getByRole('button', { name: 'Purchase Provisioned Throughput' }).first().click();
  await page.getByRole('textbox', { name: 'Provisioned Throughput name' }).fill(throughputName);
  await selectModel(page, 'Cohere', 'Embed English (cohere.embed-english-v3:0:512)');
  await page.getByText('Model ID: cohere.embed-english-v3:0:512').waitFor();
  await page.getByRole('button', { name: /^Select commitment term/ }).click();
  await page.getByRole('option', { name: '1 month' }).click();
  await page.getByRole('spinbutton', { name: 'Model units' }).fill('2');
  await screenshot(page, 'throughput-purchase');
  await page.getByRole('button', { name: 'Purchase Provisioned Throughput', exact: true }).click();
  const purchaseDialog = page.getByRole('dialog', {
    name: 'Confirm purchase of Provisioned Throughput',
  });
  await purchaseDialog.getByRole('checkbox').check();
  await screenshot(page, 'throughput-confirm');
  await purchaseDialog.getByRole('button', { name: 'Confirm purchase' }).click();
  await expectFlash(page, `Provisioned Throughput ${throughputName} purchased.`);
  const { provisionedThroughputs } = await api('/bedrock/provisioned-throughputs');
  const stored = provisionedThroughputs.find(({ name }) => name === throughputName);
  if (stored?.modelUnits !== 2 || stored.commitmentTerm !== 'OneMonth') {
    throw new Error(`Unexpected Provisioned Throughput: ${JSON.stringify(stored)}`);
  }
  throughputArn = stored.arn;

  log('Provisioned Throughput details; delete it from the list');
  const row = page.getByRole('row').filter({ hasText: throughputName });
  await row.getByText('In service').waitFor();
  await screenshot(page, 'throughput-list');
  await page.getByRole('link', { name: throughputName }).click();
  await page.getByRole('heading', { name: 'Provisioned Throughput overview' }).waitFor();
  await screenshot(page, 'throughput-detail');
  await page.goBack();
  await page.getByRole('radio', { name: `Select ${throughputName}` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await screenshot(page, 'throughput-delete');
  await page
    .getByRole('dialog', { name: `Delete ${throughputName}?` })
    .getByRole('button', { name: 'Confirm' })
    .click();
  await expectFlash(page, `Provisioned Throughput ${throughputName} deleted.`);
  throughputArn = '';
}

async function batchInference(page) {
  log('Batch inference: create a job with a new service role');
  await openPage(
    page,
    `${BASE_URL}/bedrock/batch-inference`,
    page.getByRole('heading', { name: /Batch inference jobs/ }),
  );
  await expectTitle(page, 'Batch Inference | Amazon Bedrock');
  await page.getByRole('button', { name: 'Create job' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create batch inference job' }).waitFor();
  await page.getByPlaceholder('Enter a job name').fill(jobName);
  await selectModel(page, 'Anthropic', 'Claude Haiku 4.5');
  await page.getByRole('spinbutton', { name: 'Timeout in hours' }).fill('24');
  await page
    .getByRole('textbox', { name: 'Input data S3 location' })
    .fill(`s3://${bucketName}/${INPUT_KEY}`);
  await page.getByRole('button', { name: 'Browse S3' }).nth(1).click();
  const browser = page.getByRole('dialog', { name: 'Choose an S3 bucket' });
  await browser.getByRole('radio', { name: bucketName, exact: true }).check();
  await browser.getByRole('button', { name: 'Choose' }).click();
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot(page, 'job-create');
  await page.getByRole('button', { name: 'Create batch inference job', exact: true }).click();
  const jobId = await waitForResourcePage(page, JOB_ID_IN_URL);
  roleCreated = true;
  await expectFlash(page, `Batch inference job ${jobName} created.`);
  await page.getByRole('heading', { level: 1, name: jobName }).waitFor();

  log(`Waiting for job ${jobId} to complete (the page refreshes by itself)`);
  await page
    .getByText('2 of 2 processed, 2 succeeded, 0 failed')
    .waitFor({ timeout: JOB_TIMEOUT_MS });
  await page.getByText('Completed', { exact: true }).waitFor();
  const { job } = await api(`/bedrock/batch-inference-jobs/${jobId}`);
  if (
    !job.modelId.endsWith(HAIKU_4_5_ID) ||
    job.timeoutHours !== 24 ||
    job.outputS3Uri !== `s3://${bucketName}/`
  ) {
    throw new Error(`Unexpected job: ${JSON.stringify(job)}`);
  }
  await screenshot(page, 'job-detail');

  log('Stop a running job from the list');
  const { job: stopJob } = await api(
    '/bedrock/batch-inference-jobs',
    jsonInit('POST', {
      jobName: stopJobName,
      modelId: HAIKU_4_5_ID,
      invocationType: 'InvokeModel',
      inputS3Uri: `s3://${bucketName}/${INPUT_KEY}`,
      outputS3Uri: `s3://${bucketName}/stopped/`,
      roleArn: job.roleArn,
    }),
  );
  await openPage(
    page,
    `${BASE_URL}/bedrock/batch-inference`,
    page.getByRole('link', { name: stopJobName, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${stopJobName}` }).check();
  await page.getByRole('button', { name: 'Stop job' }).click();
  const dialog = page.getByRole('dialog', { name: `Stop job ${stopJobName}?` });
  await dialog.getByRole('button', { name: 'Stop job' }).click();
  await expectFlash(page, `Stopping batch inference job ${stopJobName}.`);
  const { job: stopped } = await api(`/bedrock/batch-inference-jobs/${stopJob.id}`);
  if (!['Stopping', 'Stopped'].includes(stopped.status)) {
    throw new Error(`The job did not stop: ${stopped.status}`);
  }
  await screenshot(page, 'jobs-list');
}

async function cleanUp() {
  if (profileId) {
    await fetch(`${API_URL}/bedrock/inference-profiles/${profileId}`, { method: 'DELETE' });
    log(`Cleaned up profile ${profileId}`);
  }
  if (routerArn) {
    await fetch(`${API_URL}/bedrock/prompt-routers/${encodeURIComponent(routerArn)}`, {
      method: 'DELETE',
    });
    log(`Cleaned up router ${routerArn}`);
  }
  if (throughputArn) {
    await fetch(`${API_URL}/bedrock/provisioned-throughputs/${encodeURIComponent(throughputArn)}`, {
      method: 'DELETE',
    });
    log(`Cleaned up Provisioned Throughput ${throughputArn}`);
  }
  if (bucketCreated) {
    await fetch(`${API_URL}/s3/buckets/${bucketName}/empty`, { method: 'POST' });
    await fetch(`${API_URL}/s3/buckets/${bucketName}`, { method: 'DELETE' });
    log(`Cleaned up bucket ${bucketName}`);
  }
  // The form may have created the role even when a later step failed
  const role = await fetch(`${API_URL}/iam/roles/${roleName}`, { method: 'DELETE' });
  if (roleCreated || role.ok) log(`Cleaned up role ${roleName} (${role.status})`);
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await prepareData();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await inferenceProfiles(page);
    await promptRouters(page);
    await provisionedThroughput(page);
    await batchInference(page);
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
  console.error(`[bedrock-inference smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
