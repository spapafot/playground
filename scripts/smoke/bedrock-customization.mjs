// Browser smoke test for the Bedrock customization area: the Custom models page (Models and Jobs
// tabs), the fine-tuning job form (a new service role, the job and its custom model), the job and
// model pages, deleting a custom model from its page and another from the list, and the Settings
// page's model invocation logging (save with S3 and CloudWatch Logs, then turn it off) and data
// retention mode. Needs the API, the web dev server and the emulator running. Everything it creates
// (custom models, roles, bucket, log group) is deleted at the end and both settings are put back;
// the emulator keeps the customization jobs listed (Bedrock cannot delete them).
// Usage: node scripts/smoke/bedrock-customization.mjs [screenshot directory]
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
const JOB_ARN_IN_URL = /\/bedrock\/custom-models\/jobs\/([^/?]+)$/;
const NAME_PREFIX = 'lc-bedrock-customization';
const BASE_MODEL_ID = 'amazon.nova-micro-v1:0';
const TRAINING_KEY = 'train/data.jsonl';
const POLL_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 500;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-customization');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const jobName = `${NAME_PREFIX}-smoke-job-${suffix}`;
const modelName = `${NAME_PREFIX}-smoke-model-${suffix}`;
const listJobName = `${NAME_PREFIX}-smoke-job2-${suffix}`;
const copyName = `${NAME_PREFIX}-smoke-copy-${suffix}`;
const distillationJobName = `${NAME_PREFIX}-smoke-distill-${suffix}`;
const distilledModelName = `${NAME_PREFIX}-smoke-distilled-${suffix}`;
const listModelName = `${NAME_PREFIX}-smoke-model2-${suffix}`;
const roleName = `${NAME_PREFIX}-smoke-role-${suffix}`;
const loggingRoleName = `${NAME_PREFIX}-smoke-logs-${suffix}`;
const bucketName = `${NAME_PREFIX}-smoke-${suffix}`;
const logGroupName = `/${NAME_PREFIX}/smoke-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let loggingBefore = null;
let loggingTouched = false;
let retentionModeBefore = null;
let expectedConflictPath = null;

function log(message) {
  console.log(`[bedrock-customization smoke] ${message}`);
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

/** A save that this script lets the API refuse on purpose; any other 409 is still a problem. */
function isExpectedConflict(response) {
  return (
    expectedConflictPath !== null &&
    response.status() === 409 &&
    response.request().method() === 'PUT' &&
    response.url().includes(expectedConflictPath)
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
    for (const warmUpPath of [
      '/bedrock/custom-models',
      '/bedrock/custom-models/create-fine-tuning-job',
      '/bedrock/settings',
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

async function prepare() {
  await api('/s3/buckets', jsonInit('POST', { name: bucketName }));
  const records = [1, 2]
    .map((index) =>
      JSON.stringify({
        schemaVersion: 'bedrock-conversation-2024',
        messages: [
          { role: 'user', content: [{ text: `Question ${index}` }] },
          { role: 'assistant', content: [{ text: `Answer ${index}` }] },
        ],
      }),
    )
    .join('\n');
  await api(`/s3/buckets/${bucketName}/object?key=${encodeURIComponent(TRAINING_KEY)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/jsonl' },
    body: records,
  });
  await api('/cloudwatch/log-groups', jsonInit('POST', { name: logGroupName }));
  ({ loggingConfig: loggingBefore } = await api('/bedrock/invocation-logging'));
  log(`Created bucket ${bucketName} and log group ${logGroupName}`);
}

async function listPage(page) {
  log('Custom models');
  await openPage(
    page,
    `${BASE_URL}/bedrock/custom-models`,
    page.getByRole('heading', { level: 1, name: 'Custom models' }),
  );
  await page.getByText('Customization techniques').waitFor();
  await page.getByText(/no longer be able to access Continued pre-training/).waitFor();
  await page.getByPlaceholder('Find model').waitFor();
  await expectTitle(page, 'Custom models | Amazon Bedrock');
  await page.getByRole('heading', { level: 2, name: /^Models/ }).waitFor();
  await screenshot(page, 'list');
}

/** The default VPC with its first subnet and its default security group. */
async function chooseDefaultVpc(page) {
  await page.getByRole('button', { name: /VPC settings/ }).click();
  await page.getByRole('button', { name: /^VPC No VPC/ }).click();
  await page.getByRole('option', { name: /default/ }).click();
  await page.getByRole('button', { name: /^Subnets/ }).click();
  await page
    .getByRole('option', { name: /^subnet-/ })
    .first()
    .click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Security groups/ }).click();
  await page
    .getByRole('option', { name: /default/ })
    .first()
    .click();
  await page.keyboard.press('Escape');
}

async function createFineTuningJob(page) {
  log('Create fine-tuning job');
  await page.getByRole('button', { name: 'Create', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Supervised fine-tuning job' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create Fine-tuning job' }).waitFor();
  await expectTitle(page, 'Create Fine-tuning job | Amazon Bedrock');
  await screenshot(page, 'create-form-empty');
  await page.getByRole('button', { name: 'Select model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: 'Amazon', exact: true }).click();
  await dialog
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: 'Nova Micro', exact: true })
    .click();
  await screenshot(page, 'select-model');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await page.getByText('Nova Micro', { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Fine-tuned model name' }).fill(modelName);
  await page.getByRole('textbox', { name: 'Job name' }).fill(jobName);
  await page
    .getByRole('textbox', { name: 'Training data S3 location' })
    .fill(`s3://${bucketName}/${TRAINING_KEY}`);
  await page.getByRole('textbox', { name: 'Epochs' }).fill('3');
  await page
    .getByRole('textbox', { name: 'Output data S3 location' })
    .fill(`s3://${bucketName}/output/`);
  await chooseDefaultVpc(page);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create job', exact: true }).click();

  await page.waitForURL(JOB_ARN_IN_URL);
  await expectFlash(page, `Fine-tuning job ${jobName} created.`);
  await page.getByRole('heading', { level: 1, name: jobName }).waitFor();
  // The emulator completes a fine-tuning job within a second; the page polls until then
  await page.getByText('Completed', { exact: true }).waitFor();
  await page.getByText('Epochs', { exact: true }).waitFor();
  if (await page.getByRole('button', { name: 'Stop job' }).count()) {
    throw new Error('A completed job still offers Stop job.');
  }
  const jobArn = decodeURIComponent(JOB_ARN_IN_URL.exec(page.url())?.[1] ?? '');
  const { job } = await api(`/bedrock/customization-jobs/${encodeURIComponent(jobArn)}`);
  if (!job.roleArn.endsWith(`:role/${roleName}`))
    throw new Error(`Unexpected role: ${job.roleArn}`);
  if (job.vpc?.subnetIds.length !== 1 || job.vpc.securityGroupIds.length !== 1) {
    throw new Error(`Unexpected VPC: ${JSON.stringify(job.vpc)}`);
  }
  if (job.hyperParameters.epochCount !== '3') {
    throw new Error(`Unexpected hyperparameters: ${JSON.stringify(job.hyperParameters)}`);
  }
  await screenshot(page, 'job');
}

async function copyModel(page) {
  log('Copy the custom model');
  await page.goto(`${BASE_URL}/bedrock/custom-models`);
  await page.getByRole('radio', { name: `Select ${modelName}` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Copy' }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy model' });
  await dialog.getByRole('textbox', { name: 'Model name' }).fill(copyName);
  await screenshot(page, 'copy-dialog');
  await dialog.getByRole('button', { name: 'Copy model' }).click();
  await expectFlash(page, `Copying ${modelName} to ${copyName}.`);
  // The name turns into a link once the copy job has made the model
  await page.getByRole('link', { name: copyName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: copyName }).waitFor();
  await page.getByText('Copied from', { exact: true }).waitFor();
  await screenshot(page, 'copied-model');
  await page.goto(`${BASE_URL}/bedrock/custom-models`);
  await page.getByRole('link', { name: copyName, exact: true }).waitFor();
  await screenshot(page, 'list-with-models');
}

async function deleteModelFromItsPage(page) {
  log('Custom model page and Delete');
  await page.getByRole('link', { name: modelName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: modelName }).waitFor();
  await page.getByText('Active', { exact: true }).waitFor();
  await page.getByRole('link', { name: jobName, exact: true }).waitFor();
  await screenshot(page, 'model');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete custom model?' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Custom model ${modelName} deleted.`);
  await page.waitForURL(/\/bedrock\/custom-models$/);
  await page.getByRole('heading', { level: 2, name: /^Models/ }).waitFor();
  // The job of a deleted model stays listed, with the name as plain text
  await page.getByRole('link', { name: modelName, exact: true }).waitFor({ state: 'detached' });
  await page.getByRole('row', { name: modelName }).getByText('Completed').waitFor();
}

async function createDistillationJob(page) {
  log('Create distillation job');
  await page.goto(`${BASE_URL}/bedrock/custom-models`);
  await page.getByRole('button', { name: 'Create', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Distillation job' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create Distillation job' }).waitFor();
  await expectTitle(page, 'Create Distillation job | Amazon Bedrock');
  await screenshot(page, 'distillation-form-empty');
  await page.getByRole('textbox', { name: 'Job name' }).fill(distillationJobName);
  await page.getByRole('textbox', { name: 'Distilled model name' }).fill(distilledModelName);
  await page.getByRole('button', { name: 'Select Teacher Model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: 'Amazon', exact: true }).click();
  await dialog
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: 'Nova Pro', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('button', { name: /Select a student model/ }).click();
  await page.getByRole('option', { name: 'Nova Micro' }).click();
  await page.getByRole('radio', { name: /Provide access to invocation logs/ }).check();
  await page
    .getByRole('textbox', { name: 'S3 location to access logs' })
    .fill(`s3://${bucketName}/logs/`);
  await page.getByRole('button', { name: 'Add filters for request metadata' }).click();
  const filter = page.getByRole('group', { name: 'Filter 1' });
  await filter.getByRole('textbox', { name: 'Key' }).fill('Department');
  await filter.getByRole('textbox', { name: 'Value' }).fill('Human Resources');
  await page
    .getByRole('textbox', { name: 'Output data S3 location' })
    .fill(`s3://${bucketName}/output/`);
  await page.getByRole('radio', { name: 'Use an existing service role' }).check();
  await page.getByRole('button', { name: /Choose a service role|Service role/ }).click();
  await page.getByRole('option', { name: roleName }).click();
  await screenshot(page, 'distillation-form');
  await page.getByRole('button', { name: 'Create job', exact: true }).click();

  await page.waitForURL(JOB_ARN_IN_URL);
  await expectFlash(page, `Distillation job ${distillationJobName} created.`);
  await page.getByText('Completed', { exact: true }).waitFor();
  await page.getByText('Nova Pro', { exact: true }).waitFor();
  await page.getByText('Department equals Human Resources').waitFor();
  await screenshot(page, 'distillation-job');
}

async function waitForModel(name) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const { customModels } = await api('/bedrock/custom-models');
    if (customModels.some((model) => model.name === name)) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Custom model ${name} never appeared.`);
}

async function deleteModelFromList(page) {
  log('Delete a custom model from the list');
  const { roles } = await api('/bedrock/service-roles');
  const roleArn = roles.find((role) => role.name === roleName)?.arn;
  await api(
    '/bedrock/customization-jobs',
    jsonInit('POST', {
      customizationType: 'FINE_TUNING',
      jobName: listJobName,
      customModelName: listModelName,
      baseModelIdentifier: BASE_MODEL_ID,
      roleArn,
      trainingDataS3Uri: `s3://${bucketName}/${TRAINING_KEY}`,
      outputDataS3Uri: `s3://${bucketName}/output/`,
    }),
  );
  await waitForModel(listModelName);
  await openPage(
    page,
    `${BASE_URL}/bedrock/custom-models`,
    page.getByRole('link', { name: listModelName, exact: true }),
  );
  await page.getByPlaceholder('Find model').fill(listModelName);
  await page.getByRole('radio', { name: `Select ${listModelName}` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete custom model?' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Custom model ${listModelName} deleted.`);
  await page.getByRole('link', { name: listModelName, exact: true }).waitFor({ state: 'detached' });
  await screenshot(page, 'after-delete');
}

async function invocationLogging(page) {
  log('Settings: save model invocation logging');
  await openPage(
    page,
    `${BASE_URL}/bedrock/settings`,
    page.getByRole('heading', { level: 1, name: 'Settings' }),
  );
  await expectTitle(page, 'Settings | Amazon Bedrock');
  await page.getByRole('link', { name: 'Manage IAM policies' }).waitFor();
  const toggle = page.getByRole('checkbox', { name: /Model invocation logging/ });
  if (await toggle.isChecked()) {
    throw new Error('Logging is already on; the smoke test does not overwrite it.');
  }
  loggingTouched = true;
  await toggle.check();
  await page.getByRole('radio', { name: 'Both S3 and CloudWatch Logs' }).check();
  await page.getByRole('checkbox', { name: /^Video/ }).uncheck();
  await page.getByRole('textbox', { name: 'S3 location' }).fill(`s3://${bucketName}/invocations`);
  await page.getByRole('button', { name: /Log group name/ }).click();
  await page.getByRole('option', { name: logGroupName }).click();
  await page.getByRole('textbox', { name: /Service role name/ }).fill(loggingRoleName);
  await screenshot(page, 'settings-form');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expectFlash(page, 'Model invocation logging settings saved.');
  const { loggingConfig } = await api('/bedrock/invocation-logging');
  const expected = {
    s3Uri: `s3://${bucketName}/invocations`,
    logGroupName,
    video: false,
    text: true,
  };
  const actual = {
    s3Uri: loggingConfig?.s3Uri,
    logGroupName: loggingConfig?.cloudWatch?.logGroupName,
    video: loggingConfig?.dataTypes.video,
    text: loggingConfig?.dataTypes.text,
  };
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Unexpected logging configuration: ${JSON.stringify(loggingConfig)}`);
  }
  if (!loggingConfig.cloudWatch.roleArn.endsWith(`:role/${loggingRoleName}`)) {
    throw new Error(`Unexpected logging role: ${loggingConfig.cloudWatch.roleArn}`);
  }
  await page.getByRole('button', { name: 'Save settings' }).isDisabled();
  await screenshot(page, 'settings-saved');

  log('Settings: a save is refused once when logging was turned off elsewhere');
  await api('/bedrock/invocation-logging', { method: 'DELETE' });
  expectedConflictPath = '/bedrock/invocation-logging';
  await page.getByRole('checkbox', { name: /^Image/ }).uncheck();
  await page.getByRole('button', { name: 'Save settings' }).click();
  const changedAlert = page.getByText(
    'Model invocation logging changed since you opened this page',
  );
  await changedAlert.waitFor();
  await screenshot(page, 'settings-changed-elsewhere');
  const { loggingConfig: untouched } = await api('/bedrock/invocation-logging');
  if (untouched !== null) throw new Error('The refused save turned logging on.');
  expectedConflictPath = null;
  await page.getByRole('button', { name: 'Save settings' }).click();
  await changedAlert.waitFor({ state: 'detached' });
  const { loggingConfig: replaced } = await api('/bedrock/invocation-logging');
  if (replaced?.dataTypes.image !== false) {
    throw new Error(`The second save did not go through: ${JSON.stringify(replaced)}`);
  }

  log('Settings: turn model invocation logging off');
  await page.getByRole('checkbox', { name: /Model invocation logging/ }).uncheck();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expectFlash(page, 'Model invocation logging turned off.');
  const after = await api('/bedrock/invocation-logging');
  if (after.loggingConfig !== null) throw new Error('Logging is still on.');
}

async function dataRetention(page) {
  log('Settings: choose another data retention mode');
  const readMode = async () => (await api('/bedrock/data-retention')).dataRetention.mode;
  retentionModeBefore = await readMode();
  const select = page.getByRole('button', { name: /Account data retention mode/ });
  await select.click();
  const option = retentionModeBefore === 'none' ? /^AWS review/ : /^No data retention/;
  await page.getByRole('option', { name: option }).click();
  await screenshot(page, 'settings-data-retention');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Data retention settings saved.');
  const expected = retentionModeBefore === 'none' ? 'aws_review' : 'none';
  const actual = await readMode();
  if (actual !== expected) throw new Error(`Unexpected data retention mode: ${actual}`);
}

async function cleanUp() {
  if (retentionModeBefore) {
    await api('/bedrock/data-retention', jsonInit('PUT', { mode: retentionModeBefore }));
  }
  const { customModels } = await api('/bedrock/custom-models');
  for (const model of customModels) {
    if ([modelName, copyName, distilledModelName, listModelName].includes(model.name)) {
      await fetch(`${API_URL}/bedrock/custom-models/${encodeURIComponent(model.arn)}`, {
        method: 'DELETE',
      });
      log(`Cleaned up custom model ${model.name}`);
    }
  }
  if (loggingTouched) {
    if (loggingBefore) await api('/bedrock/invocation-logging', jsonInit('PUT', loggingBefore));
    else await fetch(`${API_URL}/bedrock/invocation-logging`, { method: 'DELETE' });
  }
  for (const name of [roleName, loggingRoleName]) {
    const response = await fetch(`${API_URL}/iam/roles/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
    if (response.ok) log(`Deleted role ${name}`);
  }
  await fetch(`${API_URL}/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, {
    method: 'DELETE',
  });
  await fetch(`${API_URL}/s3/buckets/${bucketName}/empty`, { method: 'POST' });
  await fetch(`${API_URL}/s3/buckets/${bucketName}`, { method: 'DELETE' });
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await prepare();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await listPage(page);
    await createFineTuningJob(page);
    await copyModel(page);
    await deleteModelFromItsPage(page);
    await createDistillationJob(page);
    await deleteModelFromList(page);
    await invocationLogging(page);
    await dataRetention(page);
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
  console.error(`[bedrock-customization smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
