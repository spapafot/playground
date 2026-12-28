// Browser smoke test for the Bedrock build-assess area: Data Automation (overview, blueprints:
// create, version, edit the schema, copy a stage, add to a project, delete; projects: create, edit,
// delete; libraries: create, custom vocabulary lists, association with a project, delete). The
// evaluations are in bedrock-evaluations.mjs. Needs the API, the web dev server and the
// emulator.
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
const PROJECT_TIMEOUT_MS = 60_000;
const SETTLE_MS = 1500;
/** The code editor reports a change after a short delay. */
const EDITOR_CHANGE_DELAY_MS = 800;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const PROJECT_ARN_IN_URL = /\/bedrock\/data-automation\/projects\/([^/?]+)$/;
const LIBRARY_ARN_IN_URL = /\/bedrock\/data-automation\/libraries\/([^/?]+)$/;
const BLUEPRINT_ARN_IN_URL = /\/bedrock\/data-automation\/blueprints\/([^/?]+)$/;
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
const CALLS_STANDARD_OUTPUT = {
  document: {
    granularity: ['PAGE'],
    boundingBox: false,
    generativeSummary: false,
    textFormats: ['MARKDOWN'],
    additionalFileFormat: false,
  },
  image: { extractionCategories: [], boundingBox: false, generativeFields: [] },
  video: { extractionCategories: [], boundingBox: false, generativeFields: [] },
  audio: {
    extractionCategories: ['TRANSCRIPT'],
    speakerLabeling: false,
    channelLabeling: false,
    generativeFields: [],
  },
};
const SCHEMA_SAVED_ELSEWHERE = EDITED_SCHEMA.replace('"Receipt"', '"Invoice"');

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'bedrock-build-assess');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = 'lc-bedrock-build-smoke';
const blueprintName = `${prefix}-doc-${suffix}`;
const photoBlueprintName = `${prefix}-photo-${suffix}`;
const projectName = `${prefix}-${suffix}`;
const libraryName = `${prefix}-words-${suffix}`;
const callsProjectName = `${prefix}-calls-${suffix}`;
const resultsBucketName = `${prefix}-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let expectedConflictPath = null;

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
      '/bedrock/data-automation',
      '/bedrock/data-automation/projects',
      '/bedrock/data-automation/projects/create',
      '/bedrock/data-automation/blueprints',
      '/bedrock/data-automation/blueprints/create',
      '/bedrock/data-automation/libraries',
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

async function confirmTypedDelete(page, dialogName, word = 'delete') {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('textbox').fill(word);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

/** The code editor keeps its ace instance on the editor element. */
async function setEditorText(page, text) {
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await editor.evaluate((element, value) => element.env.editor.setValue(value, -1), text);
  await page.waitForTimeout(EDITOR_CHANGE_DELAY_MS);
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
  const blueprintPath = `/bedrock/data-automation/blueprints/${encodeURIComponent(blueprintArn)}`;
  await api(blueprintPath, jsonInit('PUT', { stage: 'LIVE', schema: SCHEMA_SAVED_ELSEWHERE }));
  await setEditorText(page, EDITED_SCHEMA);
  expectedConflictPath = '/bedrock/data-automation/blueprints/';
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('The schema changed since you opened this page').waitFor();
  await screenshot(page, 'blueprint-changed-elsewhere');
  const { blueprint: untouched } = await api(blueprintPath);
  if (untouched.className !== 'Invoice') throw new Error('The refused save changed the schema.');
  expectedConflictPath = null;
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Blueprint ${blueprintName} updated.`);
  await page.getByText('Receipt', { exact: true }).first().waitFor();
  const { blueprint } = await api(blueprintPath);
  if (blueprint.className !== 'Receipt' || blueprint.latestVersion !== '1') {
    throw new Error(`Unexpected blueprint: ${JSON.stringify(blueprint)}`);
  }
  await screenshot(page, 'blueprint-detail');

  log('Copy the Live stage to Development, edit that one and copy it back');
  await page.getByRole('button', { name: 'Copy to Development' }).click();
  const newStageDialog = page.getByRole('dialog', { name: 'Copy to the Development stage' });
  await newStageDialog.getByText('has no Development stage yet').waitFor();
  await newStageDialog.getByRole('button', { name: 'Copy', exact: true }).click();
  await expectFlash(page, `Blueprint ${blueprintName} copied to the Development stage.`);
  await page.getByRole('button', { name: 'Development stage' }).waitFor();
  await page.getByRole('button', { name: 'Edit schema' }).click();
  await page.getByText(`The Development stage of ${blueprintName}.`).waitFor();
  await setEditorText(page, SCHEMA_SAVED_ELSEWHERE);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Copy to Live' }).click();
  const replaceDialog = page.getByRole('dialog', { name: 'Copy to the Live stage' });
  await replaceDialog.getByText('This replaces the Live stage').waitFor();
  await replaceDialog.getByRole('button', { name: 'Schema that is replaced' }).click();
  await screenshot(page, 'blueprint-copy-stage');
  await replaceDialog.getByRole('button', { name: 'Copy', exact: true }).click();
  await expectFlash(page, `Blueprint ${blueprintName} copied to the Live stage.`);
  const { blueprint: published } = await api(blueprintPath);
  if (published.stages.map((item) => item.className).join() !== 'Invoice,Invoice') {
    throw new Error(`Unexpected stages: ${JSON.stringify(published.stages)}`);
  }
  await screenshot(page, 'blueprint-two-stages');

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
  await page.getByText('Completed', { exact: true }).waitFor({ timeout: PROJECT_TIMEOUT_MS });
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

async function waitForIngestionJobs(page, count) {
  await page.getByRole('tab', { name: 'Ingestion jobs' }).click();
  await page.getByRole('heading', { name: `Ingestion jobs (${count})` }).waitFor();
  // The page refreshes by itself while a job runs
  await page
    .getByRole('table', { name: 'Ingestion jobs' })
    .getByText('In progress')
    .waitFor({ state: 'detached', timeout: PROJECT_TIMEOUT_MS });
}

async function libraries(page) {
  await api('/s3/buckets', jsonInit('POST', { name: resultsBucketName }));
  const { project } = await api(
    '/bedrock/data-automation/projects',
    jsonInit('POST', {
      name: callsProjectName,
      description: 'Calls',
      standardOutput: CALLS_STANDARD_OUTPUT,
      blueprintArns: [],
    }),
  );

  log('Create a library from the overview');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation`,
    page.getByRole('link', { name: 'Manage libraries' }),
  );
  await page.getByRole('link', { name: 'Manage libraries' }).click();
  await page.getByRole('heading', { level: 1, name: 'Libraries' }).waitFor();
  await expectTitle(page, 'Data Automation Libraries | Amazon Bedrock');
  await page.getByRole('button', { name: 'Create library' }).first().click();
  const createDialog = page.getByRole('dialog', { name: 'Create library' });
  await createDialog.getByPlaceholder('Enter a library name').fill(libraryName);
  await createDialog.getByRole('textbox', { name: /Description/ }).fill('Playground smoke test');
  await screenshot(page, 'library-create');
  await createDialog.getByRole('button', { name: 'Create library', exact: true }).click();
  const libraryArn = await waitForResourcePage(page, LIBRARY_ARN_IN_URL);
  await expectFlash(page, `Library ${libraryName} created.`);

  log('Add a custom vocabulary list and edit it');
  await page.getByRole('button', { name: 'Add custom vocabulary list' }).click();
  await page.getByPlaceholder('my_vocabulary_list').fill('medical-en');
  await page.getByRole('button', { name: /^Language/ }).click();
  await page.getByRole('option', { name: 'English' }).click();
  await page.getByRole('textbox', { name: 'Phrase 1', exact: true }).fill('ibuprofen');
  await page.getByRole('button', { name: 'Add new phrase' }).click();
  await page.getByRole('textbox', { name: 'Phrase 2', exact: true }).fill('sheesha');
  await page.getByRole('textbox', { name: 'Display phrase 2 as' }).fill('Shisha');
  await page.getByPlaceholder('s3://bucket/prefix/').fill(`s3://${resultsBucketName}/results/`);
  await screenshot(page, 'library-add-vocabulary');
  await page.getByRole('button', { name: 'Add custom vocabulary list' }).click();
  await expectFlash(page, 'An ingestion job adds the list medical-en.');
  await page.getByRole('link', { name: 'medical-en', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'medical-en' }).waitFor();
  await page.getByRole('checkbox', { name: 'Select sheesha' }).check();
  await page.getByRole('button', { name: 'Delete phrases' }).click();
  await page.getByText('Phrases to delete (1): sheesha (shown as "Shisha")').waitFor();
  await screenshot(page, 'library-vocabulary');
  await page.getByRole('button', { name: 'Save updates' }).click();
  await expectFlash(page, 'An ingestion job updates the list medical-en.');
  await waitForIngestionJobs(page, 2);
  const libraryPath = `/bedrock/data-automation/libraries/${encodeURIComponent(libraryArn)}`;
  const { vocabulary } = await api(`${libraryPath}/vocabularies/medical-en`);
  if (vocabulary.phrases.map(({ text }) => text).join() !== 'ibuprofen') {
    throw new Error(`Unexpected vocabulary: ${JSON.stringify(vocabulary)}`);
  }

  log('Associate the library with a project and take it out on the page of the project');
  await page.getByRole('button', { name: /^Associated projects/ }).click();
  await page.getByRole('button', { name: 'Associate projects' }).first().click();
  const associateDialog = page.getByRole('dialog', { name: 'Associate projects' });
  await associateDialog.getByRole('button', { name: /Projects/ }).click();
  await page.getByRole('option', { name: new RegExp(callsProjectName) }).click();
  await page.keyboard.press('Escape');
  await associateDialog.getByRole('button', { name: 'Associate project', exact: true }).click();
  await expectFlash(page, `Library ${libraryName} associated with 1 project.`);
  await page.getByRole('link', { name: callsProjectName, exact: true }).waitFor();
  await screenshot(page, 'library-detail');
  await page.getByRole('link', { name: callsProjectName, exact: true }).click();
  await page.getByRole('link', { name: libraryName, exact: true }).waitFor();
  await screenshot(page, 'project-with-library');
  await page.getByRole('button', { name: 'Dissociate library' }).click();
  await page
    .getByRole('dialog', { name: 'Dissociate project' })
    .getByRole('button', { name: 'Dissociate project' })
    .click();
  await page.getByText('No associated library').waitFor();
  const { project: withoutLibrary } = await api(
    `/bedrock/data-automation/projects/${encodeURIComponent(project.arn)}`,
  );
  if (withoutLibrary.libraryArn !== null || withoutLibrary.description !== 'Calls') {
    throw new Error(`Unexpected project: ${JSON.stringify(withoutLibrary)}`);
  }

  log('Delete the list and the library');
  await openPage(
    page,
    `${BASE_URL}/bedrock/data-automation/libraries/${encodeURIComponent(libraryArn)}`,
    page.getByRole('link', { name: 'medical-en', exact: true }),
  );
  await page.getByRole('radio', { name: 'Select medical-en' }).check();
  await page.getByRole('button', { name: 'Delete custom vocabulary list' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete custom vocabulary list' });
  await screenshot(page, 'library-delete-vocabulary');
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByText('No custom vocabulary lists').waitFor({ timeout: PROJECT_TIMEOUT_MS });
  await waitForIngestionJobs(page, 3);
  await page.getByRole('button', { name: 'Delete library' }).click();
  await confirmTypedDelete(page, `Delete "${libraryName}" library`, 'confirm');
  await expectFlash(page, `Library ${libraryName} deleted.`);
  await page.getByRole('heading', { level: 1, name: 'Libraries' }).waitFor();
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
  const { libraries: leftLibraries } = await api('/bedrock/data-automation/libraries');
  for (const library of leftLibraries.filter((item) => item.name.startsWith(prefix))) {
    await fetch(`${API_URL}/bedrock/data-automation/libraries/${encodeURIComponent(library.arn)}`, {
      method: 'DELETE',
    });
    log(`Cleaned up library ${library.name}`);
  }
  await fetch(`${API_URL}/s3/buckets/${resultsBucketName}`, { method: 'DELETE' });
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
    const created = await blueprints(page);
    await projects(page, created);
    await libraries(page);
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
