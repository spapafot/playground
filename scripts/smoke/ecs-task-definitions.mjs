// Browser smoke test for the ECS task definitions area and the account settings. Needs the API,
// the web dev server and the emulator. It creates a task definition in the form (with "Create
// default role" when ecsTaskExecutionRole is missing), drives the revision page tabs and Manage
// tags, creates a new revision from it and a task definition with JSON, opens Deploy, then
// deregisters and deletes revisions on the family and revision pages. It also updates two
// account settings. Every revision is deregistered and deleted, the account settings get their
// original values back, the log groups the create page made are deleted, and
// ecsTaskExecutionRole is deleted again if this script created it.
// Usage: node scripts/smoke/ecs-task-definitions.mjs [screenshot directory]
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
const EDITOR_SETTLE_MS = 500;
const VIEWPORT = { width: 1440, height: 1000 };
const IMAGE = 'public.ecr.aws/docker/library/nginx:latest';
const NEW_REVISION_IMAGE = 'public.ecr.aws/docker/library/nginx:alpine';
const EXECUTION_ROLE_NAME = 'ecsTaskExecutionRole';
// The settings the Update step changes, and the values it sets
const CHANGED_SETTINGS = { awsvpcTrunking: 'enabled', fargateTaskRetirementWaitPeriod: '14' };
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ecs-task-definitions');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const family = `lc-ecs-td-smoke-${suffix}`;
const jsonFamily = `lc-ecs-td-smoke-json-${suffix}`;
const familyPath = `/ecs/task-definitions/${encodeURIComponent(family)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let createdExecutionRole = false;
let originalSettings = null;

function log(message) {
  console.log(`[ecs task definitions smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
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
      '/ecs/task-definitions',
      '/ecs/task-definitions/create',
      '/ecs/task-definitions/create?mode=json',
      '/ecs/account-settings',
      '/ecs/account-settings/edit',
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

async function chooseOption(page, selectName, optionName) {
  await page.getByRole('button', { name: selectName }).first().click();
  await page.getByRole('option', { name: optionName, exact: true }).click();
}

async function recordStartingState() {
  const role = await api('GET', `/iam/roles/${EXECUTION_ROLE_NAME}`);
  createdExecutionRole = role === null;
  const { accountSettings } = await api('GET', '/ecs/account-settings');
  originalSettings = accountSettings;
}

async function createInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/ecs/task-definitions/create`,
    page.getByRole('heading', { level: 1, name: /Create new task definition/ }),
  );
  await page.getByRole('textbox', { name: 'Task definition family' }).fill(family);
  await chooseOption(page, /^Task size CPU/, '.5 vCPU');
  await chooseOption(page, /^Task size Memory/, '2 GB');
  await page.getByRole('textbox', { name: 'Container - 1 image URI' }).fill(IMAGE);

  // Browse ECR images lists Playground's repositories; the smoke only opens and closes it
  await page.getByRole('button', { name: 'Browse ECR images' }).click();
  const browseDialog = page.getByRole('dialog', { name: 'Browse ECR images' });
  await browseDialog.getByRole('button', { name: /Repository/ }).waitFor();
  await browseDialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Add environment variable' }).click();
  await page.getByRole('textbox', { name: 'Environment variable key' }).fill('MODE');
  await page.getByRole('textbox', { name: 'Environment variable value' }).fill('smoke');
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Task definition ${family}:1 has been successfully created.`);
  await page.getByRole('heading', { level: 1, name: new RegExp(`^${family}:1`) }).waitFor();
  await page.getByRole('link', { name: EXECUTION_ROLE_NAME }).first().waitFor();
  await page.getByRole('cell', { name: IMAGE }).waitFor();
  await screenshot(page, 'revision-containers');
  // The create page makes the awslogs log group, or the task could not start with the default role
  if (!(await api('GET', logGroupPath(family)))) {
    throw new Error(`the log group of ${family} was not created`);
  }
  log(`Created ${family}:1 in the form, with its log group`);
}

async function checkRevisionTabs(page) {
  await page.getByRole('tab', { name: 'JSON' }).click();
  await page.getByRole('button', { name: 'Download JSON' }).waitFor();
  await page.getByText('"MODE"').first().waitFor();
  await page.getByRole('tab', { name: 'Storage' }).click();
  await page.getByText('Default (20 GiB)').waitFor();
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add tag' }).click();
  await dialog.getByRole('textbox', { name: /Key/ }).last().fill('smoke');
  await dialog.getByRole('textbox', { name: /Value/ }).last().fill('yes');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Updated the tags of ${family}:1.`);
  await page.getByRole('rowheader', { name: 'smoke' }).waitFor();
  await screenshot(page, 'revision-tags');
  log('Revision JSON, Storage and Tags tabs work');
}

async function createNewRevision(page) {
  await page.getByRole('button', { name: 'Create new revision' }).click();
  await page.getByRole('menuitem', { name: 'Create new revision', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /Create new revision/ }).waitFor();
  const familyInput = page.getByRole('textbox', { name: 'Task definition family' });
  if ((await familyInput.inputValue()) !== family)
    problems.push('Create new revision lost the family');
  await page.getByRole('textbox', { name: 'Container - 1 image URI' }).fill(NEW_REVISION_IMAGE);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Task definition ${family}:2 has been successfully created.`);
  await page.getByRole('cell', { name: NEW_REVISION_IMAGE }).waitFor();
  const { taskDefinition, tags } = await api('GET', `/ecs/task-definitions/${family}/2`);
  if (taskDefinition.cpu !== '512' || taskDefinition.memory !== '2048') {
    problems.push(`Revision 2 has the task size ${taskDefinition.cpu}/${taskDefinition.memory}`);
  }
  if (tags.smoke !== 'yes') problems.push('Revision 2 did not keep the tags of revision 1');
  log(`Created ${family}:2 from revision 1`);
}

async function createWithJson(page) {
  await openPage(
    page,
    `${BASE_URL}/ecs/task-definitions/create?mode=json`,
    page.getByRole('heading', { level: 1, name: /Create new task definition with JSON/ }),
  );
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await page.getByText('"requiresCompatibilities"').first().waitFor();
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  // Typing key by key races ace's live autocompletion, which swallows some keys
  await page.keyboard.insertText(
    JSON.stringify({
      family: jsonFamily,
      requiresCompatibilities: ['FARGATE'],
      networkMode: 'awsvpc',
      cpu: '256',
      memory: '512',
      containerDefinitions: [
        { name: 'web', image: IMAGE, essential: true, portMappings: [{ containerPort: 80 }] },
      ],
    }),
  );
  await page.waitForTimeout(EDITOR_SETTLE_MS);
  await screenshot(page, 'create-json');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Task definition ${jsonFamily}:1 has been successfully created.`);
  await page.getByRole('heading', { level: 1, name: new RegExp(`^${jsonFamily}:1`) }).waitFor();
  log(`Created ${jsonFamily}:1 with JSON`);
}

async function checkListAndDeploy(page) {
  await openPage(
    page,
    `${BASE_URL}/ecs/task-definitions`,
    page.getByRole('heading', { level: 1, name: /Task definitions/ }),
  );
  await page.getByPlaceholder('Filter task definitions').fill(family);
  await page.getByRole('link', { name: family, exact: true }).waitFor();
  await page.getByRole('radio', { name: `Select ${family}` }).check();
  await page.getByRole('button', { name: 'Deploy' }).click();
  await page.getByRole('menuitem', { name: 'Run task' }).click();
  const dialog = page.getByRole('dialog', { name: 'Choose a cluster' });
  await dialog.getByRole('button', { name: /Existing cluster/ }).waitFor();
  await screenshot(page, 'deploy-choose-cluster');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  log('The list filters by family and Deploy asks for a cluster');
}

async function deregisterAndDeleteOnFamilyPage(page) {
  await openPage(
    page,
    `${BASE_URL}${familyPath}`,
    page.getByRole('link', { name: `${family}:1`, exact: true }),
  );
  await page.getByRole('checkbox', { name: `Select ${family}:1` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Deregister' }).click();
  const deregisterDialog = page.getByRole('dialog', { name: `Deregister ${family}:1?` });
  await deregisterDialog.getByRole('button', { name: 'Deregister' }).click();
  await expectFlash(page, `Deregistered ${family}:1.`);
  await page.getByRole('link', { name: `${family}:1`, exact: true }).waitFor({ state: 'detached' });

  await chooseOption(page, /Filter status/, 'Inactive');
  await page.getByRole('checkbox', { name: `Select ${family}:1` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const deleteDialog = page.getByRole('dialog', { name: `Delete ${family}:1?` });
  await deleteDialog.getByRole('textbox').fill('delete');
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted ${family}:1.`);
  await screenshot(page, 'family-after-delete');
  log('Deregistered and deleted revision 1 on the family page');
}

async function deregisterAndDeleteOnRevisionPage(page) {
  await openPage(
    page,
    `${BASE_URL}${familyPath}/2`,
    page.getByRole('cell', { name: NEW_REVISION_IMAGE }),
  );
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Deregister' }).click();
  await page
    .getByRole('dialog', { name: `Deregister ${family}:2?` })
    .getByRole('button', { name: 'Deregister' })
    .click();
  await expectFlash(page, `Deregistered ${family}:2.`);
  await page.getByText('INACTIVE').first().waitFor();

  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const deleteDialog = page.getByRole('dialog', { name: `Delete ${family}:2?` });
  await deleteDialog.getByRole('textbox').fill('delete');
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted ${family}:2.`);
  await page.getByRole('heading', { level: 1, name: new RegExp(`^${family}`) }).waitFor();
  log('Deregistered and deleted revision 2 on the revision page');
}

async function updateAccountSettings(page) {
  await openPage(
    page,
    `${BASE_URL}/ecs/account-settings`,
    page.getByRole('heading', { level: 2, name: /Fargate task retirement/ }),
  );
  await page.getByText('emulator', { exact: true }).waitFor();
  await screenshot(page, 'account-settings');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Update account settings' }).waitFor();
  const trunking = page.getByRole('checkbox', { name: /AWSVPC Trunking/ });
  if (await trunking.isChecked()) {
    problems.push('AWSVPC Trunking was already on; the smoke expects the root value');
  }
  await trunking.click();
  await chooseOption(page, /Fargate task retirement wait period/, '14 days');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Account settings updated.');
  await page.getByText('14 days', { exact: true }).waitFor();
  const { accountSettings } = await api('GET', '/ecs/account-settings');
  for (const [name, value] of Object.entries(CHANGED_SETTINGS)) {
    const stored = accountSettings.settings.find((setting) => setting.name === name)?.value;
    if (stored !== value) problems.push(`${name} is ${stored} after Update, not ${value}`);
  }
  await screenshot(page, 'account-settings-updated');
  log('Updated AWSVPC Trunking and the task retirement wait period');
}

async function restoreAccountSettings() {
  if (!originalSettings) return;
  const { accountSettings: current } = await api('GET', '/ecs/account-settings');
  for (const name of Object.keys(CHANGED_SETTINGS)) {
    const original = originalSettings.settings.find((setting) => setting.name === name);
    const now = current.settings.find((setting) => setting.name === name);
    const wasCallerValue = original?.principalArn === originalSettings.principalArn;
    const isCallerValue = now?.principalArn === current.principalArn;
    try {
      // A value the caller had set is put back; a root value comes back once the caller's is gone
      if (wasCallerValue && now?.value !== original.value) {
        await api('PUT', '/ecs/account-settings', { settings: [{ name, value: original.value }] });
      } else if (!wasCallerValue && isCallerValue) {
        await api('DELETE', `/ecs/account-settings/${name}`);
      }
    } catch (error) {
      problems.push(`restoring ${name}: ${error.message}`);
    }
  }
}

function logGroupPath(familyName) {
  return `/cloudwatch/log-groups/${encodeURIComponent(`/ecs/${familyName}`)}`;
}

async function deleteFamily(familyName) {
  const body = await api('GET', `/ecs/task-definitions/${encodeURIComponent(familyName)}`);
  for (const { revision, status } of body?.revisions ?? []) {
    const revisionPath = `/ecs/task-definitions/${encodeURIComponent(familyName)}/${revision}`;
    if (status === 'ACTIVE') await api('POST', `${revisionPath}/deregister`);
    if (status !== 'DELETE_IN_PROGRESS') await api('DELETE', revisionPath);
  }
}

async function cleanUp() {
  for (const familyName of [family, jsonFamily]) {
    await deleteFamily(familyName).catch((error) =>
      problems.push(`cleaning up ${familyName}: ${error.message}`),
    );
    await api('DELETE', logGroupPath(familyName)).catch((error) =>
      problems.push(`deleting the log group of ${familyName}: ${error.message}`),
    );
  }
  await restoreAccountSettings();
  if (createdExecutionRole) {
    await api('DELETE', `/iam/roles/${EXECUTION_ROLE_NAME}`).catch((error) =>
      problems.push(`deleting ${EXECUTION_ROLE_NAME}: ${error.message}`),
    );
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    await recordStartingState();
    const page = await browser.newPage({ viewport: VIEWPORT });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createInForm(page);
    await checkRevisionTabs(page);
    await createNewRevision(page);
    await createWithJson(page);
    await checkListAndDeploy(page);
    await deregisterAndDeleteOnFamilyPage(page);
    await deregisterAndDeleteOnRevisionPage(page);
    await updateAccountSettings(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[ecs task definitions smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
