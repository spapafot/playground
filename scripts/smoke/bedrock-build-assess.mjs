// Browser smoke test for the Bedrock build-assess area: Data Automation (overview, blueprints:
// create, version, edit the schema, add to a project, delete; projects: create, edit, delete) and
// Evaluations (create an automatic evaluation with a new service role, watch it complete, stop
// another job, delete both). Needs the API, the web dev server and the emulator running.
// Everything it creates is deleted at the end (names start with lc-bedrock-build-smoke).
// Usage: node scripts/smoke/bedrock-build-assess.mjs [screenshot directory]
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
const POLL_INTERVAL_MS = 1000;
const SETTLE_MS = 1500;
/** The code editor reports a change after a short delay. */
const EDITOR_CHANGE_DELAY_MS = 800;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const PROJECT_ARN_IN_URL = /\/bedrock\/data-automation\/projects\/([^/?]+)$/;
const BLUEPRINT_ARN_IN_URL = /\/bedrock\/data-automation\/blueprints\/([^/?]+)$/;
const JOB_ARN_IN_URL = /\/bedrock\/evaluations\/([^/?]+)$/;
const FINISHED_JOB_STATUSES = new Set(['Completed', 'Failed', 'Stopped']);
const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
const EDITED_SCHEMA = JSON.stringify({
  $schema: 'http://json-schema.org/draft-07/schema#',
  description: 'Smoke test receipts',
  class: 'Receipt',
  type: 'object',
  definitions: {},
  properties: {
    total: { type: 'number', inferenceType: 'explicit', instruction: 'The receipt total' },
  },
});

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-build-assess');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = 'lc-bedrock-build-smoke';
const blueprintName = `${prefix}-doc-${suffix}`;
const photoBlueprintName = `${prefix}-photo-${suffix}`;
const projectName = `${prefix}-${suffix}`;
const jobName = `${prefix}-${suffix}`;
const stopJobName = `${prefix}-stop-${suffix}`;
const bucketName = `${prefix}-${suffix}`;
const roleName = `${prefix}-role-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let bucketCreated = false;

function log(message) {
  console.log(`[bedrock-build-assess smoke] ${message}`);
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
      '/bedrock/data-automation',
      '/bedrock/data-automation/projects',
      '/bedrock/data-automation/projects/create',
      '/bedrock/data-automation/blueprints',
      '/bedrock/data-automation/blueprints/create',
      '/bedrock/evaluations',
      '/bedrock/evaluations/create',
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

/** Waits until the form has moved on to the new resource's page and returns its ARN. */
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

/** The code editor keeps its ace instance on the editor element. */
async function setEditorText(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await editor.evaluate((element, value) => element.env.editor.setValue(value, -1), text);
  await page.waitForTimeout(EDITOR_CHANGE_DELAY_MS);
}

async function waitForJob(arn, done) {
  const deadline = Date.now() + JOB_TIMEOUT_MS;
  for (;;) {
    const { evaluationJob } = await api(`/bedrock/evaluation-jobs/${encodeURIComponent(arn)}`);
    if (done(evaluationJob.status) || Date.now() > deadline) return evaluationJob;
    await sleep(POLL_INTERVAL_MS);
  }
}

async function prepareData() {
  log(`Creating bucket ${bucketName}`);
  await api('/s3/buckets', jsonInit('POST', { name: bucketName }));
  bucketCreated = true;
}

async function blueprints(page) {
  log('Data Automation overview');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation`,
    page.getByRole('link', { name: 'Manage blueprints' }),
  );
  await expectTitle(page, 'Data Automation overview | Amazon Bedrock');
  await screenshot(page, 'overview');
  await page.getByRole('link', { name: 'Manage blueprints' }).click();
  await page.getByRole('heading', { level: 1, name: 'Custom output setup' }).waitFor();
  await expectTitle(page, 'Data Automation Blueprints | Amazon Bedrock');

  log('Create blueprint with the schema template');
  await page.getByRole('button', { name: 'Create blueprint' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create blueprint' }).waitFor();
  await page.getByPlaceholder('Enter a blueprint name').fill(blueprintName);
  await page.locator('.ace_editor').first().waitFor();
  await screenshot(page, 'blueprint-create');
  await page.getByRole('button', { name: 'Create blueprint', exact: true }).click();
  const blueprintArn = await waitForResourcePage(page, BLUEPRINT_ARN_IN_URL);
  await expectFlash(page, `Blueprint ${blueprintName} created.`);
  await page.getByRole('heading', { level: 1, name: blueprintName }).waitFor();
  await page.getByText('MyClass').first().waitFor();

  log('Create a version and edit the schema');
  await page.getByRole('button', { name: 'Create version' }).click();
  await expectFlash(page, `Version 1 of blueprint ${blueprintName} created.`);
  await page.getByRole('button', { name: 'Version 1', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Edit schema' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit blueprint' }).waitFor();
  await setEditorText(page, EDITED_SCHEMA);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Blueprint ${blueprintName} updated.`);
  await page.getByText('Receipt', { exact: true }).first().waitFor();
  const { blueprint } = await api(
    `/bedrock/data-automation/blueprints/${encodeURIComponent(blueprintArn)}`,
  );
  if (blueprint.className !== 'Receipt' || blueprint.latestVersion !== '1') {
    throw new Error(`Unexpected blueprint: ${JSON.stringify(blueprint)}`);
  }
  await screenshot(page, 'blueprint-detail');

  const { blueprint: photo } = await api(
    '/bedrock/data-automation/blueprints',
    jsonInit('POST', { name: photoBlueprintName, type: 'IMAGE', schema: EDITED_SCHEMA }),
  );
  return { blueprintArn, photoArn: photo.arn };
}

async function projects(page, { blueprintArn, photoArn }) {
  log('Create project with a custom output blueprint');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation/projects`,
    page.getByRole('heading', { level: 1, name: 'Projects' }),
  );
  await expectTitle(page, 'Data Automation Projects | Amazon Bedrock');
  await page.getByRole('button', { name: 'Create project' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create project' }).waitFor();
  await page.getByPlaceholder('Enter a project name').fill(projectName);
  await page.getByRole('textbox', { name: /Project description/ }).fill('Playground smoke test');
  await page.getByRole('checkbox', { name: /^Plain text/ }).check();
  await page.getByRole('tab', { name: 'Audio' }).click();
  await page.getByRole('checkbox', { name: /^Speaker labeling/ }).check();
  await page
    .getByRole('button', { name: /Blueprints/ })
    .first()
    .click();
  await page.getByRole('option', { name: new RegExp(blueprintName) }).click();
  await page.keyboard.press('Escape');
  await screenshot(page, 'project-create');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  const projectArn = await waitForResourcePage(page, PROJECT_ARN_IN_URL);
  await expectFlash(page, `Project ${projectName} created.`);
  await page.getByRole('heading', { level: 1, name: projectName }).waitFor();
  log('Waiting for the project to complete (the page refreshes by itself)');
  await page.getByText('Completed', { exact: true }).waitFor({ timeout: JOB_TIMEOUT_MS });
  await page.getByRole('link', { name: blueprintName, exact: true }).waitFor();
  const projectPath = `/bedrock/data-automation/projects/${encodeURIComponent(projectArn)}`;
  const { project } = await api(projectPath);
  if (
    !project.standardOutput.document.textFormats.includes('PLAIN_TEXT') ||
    !project.standardOutput.audio.speakerLabeling ||
    project.blueprints[0]?.arn !== blueprintArn
  ) {
    throw new Error(`Unexpected project: ${JSON.stringify(project)}`);
  }
  await screenshot(page, 'project-detail');

  log('Edit the project');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit project' }).waitFor();
  await page.getByRole('textbox', { name: /Project description/ }).fill('Edited by the smoke test');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Project ${projectName} updated.`);
  await page.getByText('Edited by the smoke test').first().waitFor();

  log('Add the image blueprint to the project from Custom output setup');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation/blueprints`,
    page.getByRole('link', { name: photoBlueprintName, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${photoBlueprintName}` }).check();
  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Add to an existing project' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add to project' });
  await addDialog
    .getByRole('button', { name: /Project/ })
    .first()
    .click();
  await page.getByRole('option', { name: new RegExp(projectName) }).click();
  await addDialog.getByRole('button', { name: 'Add to project', exact: true }).click();
  await expectFlash(page, `Blueprint ${photoBlueprintName} added to project ${projectName}.`);
  const { project: withPhoto } = await api(projectPath);
  const blueprintArns = withPhoto.blueprints.map((item) => item.arn);
  if (!blueprintArns.includes(photoArn) || withPhoto.description !== 'Edited by the smoke test') {
    throw new Error(`Unexpected project after Add to project: ${JSON.stringify(withPhoto)}`);
  }
  await screenshot(page, 'blueprints-list');

  log('Delete the project from the list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation/projects`,
    page.getByRole('link', { name: projectName, exact: true }),
  );
  await page.getByRole('radio', { name: `Select ${projectName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, `Delete project ${projectName}?`);
  await expectFlash(page, `Project ${projectName} deleted.`);
  await page.getByRole('link', { name: projectName, exact: true }).waitFor({ state: 'detached' });

  log('Delete both blueprints from the list');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation/blueprints`,
    page.getByRole('link', { name: blueprintName, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${blueprintName}` }).check();
  await page.getByRole('checkbox', { name: `Select ${photoBlueprintName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, 'Delete 2 blueprints?');
  await expectFlash(page, '2 blueprints deleted.');
  await page.getByRole('link', { name: blueprintName, exact: true }).waitFor({ state: 'detached' });
}

async function evaluations(page) {
  log('Evaluations: create an automatic evaluation with a new service role');
  await openPage(
    page,
    `${BASE_URL}/bedrock/evaluations`,
    page.getByRole('heading', { name: /Model evaluations/ }),
  );
  await expectTitle(page, 'Evaluation Jobs List | Amazon Bedrock');
  await screenshot(page, 'evaluations');
  await page.getByRole('button', { name: 'Create', exact: true }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Create automatic evaluation' }).waitFor();
  await page.getByRole('textbox', { name: 'Evaluation name' }).fill(jobName);
  await page.getByRole('button', { name: 'Select model' }).click();
  const modal = page.getByRole('dialog', { name: 'Select model' });
  await modal.getByRole('option', { name: 'Amazon', exact: true }).click();
  await modal
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: 'Nova Pro', exact: true })
    .click();
  await modal.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('radio', { name: 'Question and answer' }).check();
  // Accuracy of BoolQ only: every other metric and dataset makes the job longer
  await page.getByRole('button', { name: 'Remove Toxicity' }).click();
  await page.getByRole('button', { name: 'Remove Robustness' }).click();
  await page.getByRole('checkbox', { name: 'Natural Questions' }).uncheck();
  await page.getByRole('checkbox', { name: 'Trivia QA' }).uncheck();
  await page.getByRole('button', { name: 'Browse S3' }).click();
  const browser = page.getByRole('dialog', { name: 'Choose an S3 bucket' });
  await browser.getByRole('radio', { name: bucketName, exact: true }).check();
  await browser.getByRole('button', { name: 'Choose' }).click();
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot(page, 'evaluation-create');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const jobArn = await waitForResourcePage(page, JOB_ARN_IN_URL);
  await expectFlash(page, `Evaluation job ${jobName} created.`);
  await page.getByRole('heading', { level: 1, name: jobName }).waitFor();
  log('Waiting for the job to complete (the page refreshes by itself)');
  await page.getByText('Completed', { exact: true }).waitFor({ timeout: JOB_TIMEOUT_MS });
  await page.getByRole('button', { name: 'Delete', exact: true }).waitFor();
  const { evaluationJob } = await api(`/bedrock/evaluation-jobs/${encodeURIComponent(jobArn)}`);
  if (
    evaluationJob.models[0]?.modelIdentifier !== NOVA_PRO_ID ||
    evaluationJob.datasetMetricConfigs[0]?.datasetName !== 'Builtin.BoolQ' ||
    evaluationJob.outputS3Uri !== `s3://${bucketName}/`
  ) {
    throw new Error(`Unexpected evaluation job: ${JSON.stringify(evaluationJob)}`);
  }
  await screenshot(page, 'evaluation-detail');

  log('Stop a running job from the list');
  const { evaluationJob: stopJob } = await api(
    '/bedrock/evaluation-jobs',
    jsonInit('POST', {
      jobName: stopJobName,
      source: { type: 'model', modelIdentifier: NOVA_PRO_ID },
      datasets: [
        {
          taskType: 'Summarization',
          name: 'Builtin.Gigaword',
          metricNames: ['Builtin.Accuracy'],
        },
      ],
      outputS3Uri: `s3://${bucketName}/stopped/`,
      roleArn: evaluationJob.roleArn,
    }),
  );
  await openPage(
    page,
    `${BASE_URL}/bedrock/evaluations`,
    page.getByRole('link', { name: stopJobName, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${stopJobName}` }).check();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const stopDialog = page.getByRole('dialog', { name: `Stop evaluation job ${stopJobName}?` });
  await stopDialog.getByRole('button', { name: 'Stop', exact: true }).click();
  await expectFlash(page, `Stopping evaluation job ${stopJobName}.`);
  const stopped = await waitForJob(stopJob.arn, (status) => FINISHED_JOB_STATUSES.has(status));
  if (stopped.status !== 'Stopped') throw new Error(`The job did not stop: ${stopped.status}`);

  log('Delete both jobs from the list');
  await page.reload();
  await page.getByRole('link', { name: stopJobName, exact: true }).waitFor();
  await page.getByText('Stopped', { exact: true }).first().waitFor();
  await page.getByRole('checkbox', { name: `Select ${jobName}` }).check();
  await page.getByRole('checkbox', { name: `Select ${stopJobName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page, 'Delete 2 evaluation jobs?');
  await expectFlash(page, '2 evaluation jobs deleted.');
  await page.getByRole('link', { name: jobName, exact: true }).waitFor({ state: 'detached' });
  await screenshot(page, 'evaluations-after-delete');
}

async function cleanUp() {
  const { projects: leftProjects } = await api('/bedrock/data-automation/projects');
  for (const project of leftProjects.filter((item) => item.name.startsWith(prefix))) {
    await fetch(`${API_URL}/bedrock/data-automation/projects/${encodeURIComponent(project.arn)}`, {
      method: 'DELETE',
    });
    log(`Cleaned up project ${project.name}`);
  }
  const { blueprints: leftBlueprints } = await api('/bedrock/data-automation/blueprints');
  for (const blueprint of leftBlueprints.filter((item) => item.name.startsWith(prefix))) {
    await fetch(
      `${API_URL}/bedrock/data-automation/blueprints/${encodeURIComponent(blueprint.arn)}`,
      { method: 'DELETE' },
    );
    log(`Cleaned up blueprint ${blueprint.name}`);
  }
  const { evaluationJobs } = await api('/bedrock/evaluation-jobs');
  const leftJobs = evaluationJobs.filter((job) => job.name.startsWith(prefix));
  for (const job of leftJobs) {
    await fetch(`${API_URL}/bedrock/evaluation-jobs/${encodeURIComponent(job.arn)}/stop`, {
      method: 'POST',
    });
    await waitForJob(job.arn, (status) => FINISHED_JOB_STATUSES.has(status));
  }
  if (leftJobs.length > 0) {
    await fetch(
      `${API_URL}/bedrock/evaluation-jobs/batch-delete`,
      jsonInit('POST', { jobArns: leftJobs.map((job) => job.arn) }),
    );
    log(`Cleaned up ${leftJobs.length} evaluation job(s)`);
  }
  if (bucketCreated) {
    await fetch(`${API_URL}/s3/buckets/${bucketName}/empty`, { method: 'POST' });
    await fetch(`${API_URL}/s3/buckets/${bucketName}`, { method: 'DELETE' });
    log(`Cleaned up bucket ${bucketName}`);
  }
  // The form may have created the role even when a later step failed
  const role = await fetch(`${API_URL}/iam/roles/${roleName}`, { method: 'DELETE' });
  if (role.ok) log(`Cleaned up role ${roleName}`);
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
    const created = await blueprints(page);
    await projects(page, created);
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
  console.error(`[bedrock-build-assess smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
