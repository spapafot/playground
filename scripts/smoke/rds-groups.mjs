// Browser smoke test for the RDS groups pages. Needs the API, the web dev server and the
// emulator. Through the UI it creates a DB subnet group, a DB parameter group, a DB cluster
// parameter group and an option group, edits the subnet group and a parameter, copies the
// parameter group, then deletes everything again; a final sweep removes any leftovers.
// Usage: node scripts/smoke/rds-groups.mjs [screenshot directory]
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
const NAME_PREFIX = 'lc-rds-groups';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
// A dynamic integer parameter of the postgres16 family (64-2147483647)
const PARAMETER_FAMILY = 'postgres16';
const PARAMETER_NAME = 'work_mem';
const PARAMETER_VALUE = '8192';

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'rds-groups');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const names = {
  subnetGroup: `${NAME_PREFIX}-sng-${suffix}`,
  parameterGroup: `${NAME_PREFIX}-pg-${suffix}`,
  parameterGroupCopy: `${NAME_PREFIX}-pg-copy-${suffix}`,
  clusterParameterGroup: `${NAME_PREFIX}-cpg-${suffix}`,
  optionGroup: `${NAME_PREFIX}-og-${suffix}`,
};

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[rds-groups smoke] ${message}`);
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
      '/rds/subnet-groups/create',
      '/rds/subnet-groups/default',
      '/rds/parameter-groups/create',
      '/rds/parameter-groups/instance/default.postgres16',
      '/rds/parameter-groups/compare',
      '/rds/option-groups/create',
      '/rds/option-groups',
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

/** Opens a Cloudscape select or multiselect by its label and clicks the options (text is exact). */
async function choose(page, label, optionNames, scope = page) {
  await scope.getByRole('button', { name: label }).click();
  for (const optionName of optionNames) {
    // The option that is chosen already has the name "Selected <option>"
    const name =
      typeof optionName === 'string' ? new RegExp(`^(Selected )?${optionName}$`) : optionName;
    await page.getByRole('option', { name }).first().click();
  }
  await page.keyboard.press('Escape');
}

async function createSubnetGroup(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/subnet-groups/create`,
    page.getByRole('heading', { name: 'Create DB subnet group' }),
  );
  await page.getByRole('textbox', { name: 'Name' }).fill(names.subnetGroup);
  await page.getByRole('textbox', { name: 'Description' }).fill('Playground smoke test');
  await choose(page, /^VPC/, [/\(default\)/]);
  await choose(page, /^Availability Zones/, [/us-east-1a/, /us-east-1b/]);
  await choose(page, /^Subnets/, [/us-east-1a/, /us-east-1b/]);
  await page.getByRole('heading', { name: /Subnets selected \(2\)/ }).waitFor();
  await screenshot(page, 'create-subnet-group');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Successfully created ${names.subnetGroup}.`);
  await page.getByRole('link', { name: names.subnetGroup }).waitFor();
  await screenshot(page, 'subnet-groups');
  log('Created the DB subnet group');
}

async function editSubnetGroup(page) {
  await page.getByRole('link', { name: names.subnetGroup }).click();
  await page.getByRole('heading', { level: 1, name: names.subnetGroup }).waitFor();
  await page.getByRole('heading', { name: /Subnets \(2\)/ }).waitFor();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { name: 'Edit DB subnet group' }).waitFor();
  await page.getByRole('textbox', { name: 'Description' }).fill('Playground smoke test, edited');
  await choose(page, /^Availability Zones/, [/us-east-1c/]);
  await choose(page, /^Subnets/, [/us-east-1c/]);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Successfully modified ${names.subnetGroup}.`);
  await page.getByRole('heading', { name: /Subnets \(3\)/ }).waitFor();
  await page.getByText('Playground smoke test, edited').waitFor();
  await screenshot(page, 'subnet-group-details');
  log('Edited the DB subnet group: description and a third subnet');
}

async function createParameterGroup(page, name, engine, family, type) {
  await openPage(
    page,
    `${BASE_URL}/rds/parameter-groups/create`,
    page.getByRole('heading', { name: 'Create parameter group' }),
  );
  await page.getByRole('textbox', { name: 'Parameter group name' }).fill(name);
  await page.getByRole('textbox', { name: 'Description' }).fill('Playground smoke test');
  await choose(page, /^Engine type/, [engine]);
  await choose(page, /^Parameter group family/, [family]);
  await choose(page, /^Type/, [type]);
  await screenshot(
    page,
    `create-${type === 'DB Parameter Group' ? 'db' : 'cluster'}-parameter-group`,
  );
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Successfully created ${name}.`);
  await page.getByRole('link', { name }).waitFor();
  log(`Created the ${type} ${name}`);
}

async function editParameter(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/parameter-groups/instance/${names.parameterGroup}`,
    page.getByRole('heading', { level: 1, name: names.parameterGroup }),
  );
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // The details page has the same filter; wait for the edit page before typing
  await page.getByRole('button', { name: 'Save changes' }).waitFor();
  await page.getByPlaceholder('Filter parameters').fill(PARAMETER_NAME);
  const input = page.getByRole('textbox', { name: `Value of ${PARAMETER_NAME}`, exact: true });
  await input.fill(PARAMETER_VALUE);
  await screenshot(page, 'edit-parameters');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Successfully modified ${names.parameterGroup}.`);
  // The edit page stays up for a moment with the same filter; wait until it has gone
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });
  await page.getByPlaceholder('Filter parameters').fill(PARAMETER_NAME);
  const row = page.getByRole('row').filter({ hasText: PARAMETER_NAME }).first();
  await row.getByText(PARAMETER_VALUE, { exact: true }).waitFor();
  await row.getByText('user', { exact: true }).waitFor();
  await screenshot(page, 'parameter-group-details');
  log(`Set ${PARAMETER_NAME} to ${PARAMETER_VALUE}`);
}

async function copyParameterGroup(page) {
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy parameter group' });
  await dialog
    .getByRole('textbox', { name: 'New parameter group name' })
    .fill(names.parameterGroupCopy);
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Playground smoke test copy');
  await dialog.getByRole('button', { name: 'Copy', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: names.parameterGroupCopy }).waitFor();
  await page.getByPlaceholder('Filter parameters').fill(PARAMETER_NAME);
  await page
    .getByRole('row')
    .filter({ hasText: PARAMETER_NAME })
    .first()
    .getByText(PARAMETER_VALUE, { exact: true })
    .waitFor();
  log('Copied the parameter group with its changed value');
}

/** The changed group against the defaults of its family, picked on the two tabs of the list. */
async function compareWithDefaults(page) {
  const defaultGroup = `default.${PARAMETER_FAMILY}`;
  await openPage(
    page,
    `${BASE_URL}/rds/parameter-groups?tab=default`,
    page.getByPlaceholder('Filter by default parameter groups'),
  );
  await page.getByPlaceholder('Filter by default parameter groups').fill(defaultGroup);
  await page
    .getByRole('row')
    .filter({ hasText: 'DB Parameter Group' })
    .getByRole('checkbox', { name: `Select ${defaultGroup}`, exact: true })
    .check();
  await page.getByRole('tab', { name: 'Custom', exact: true }).click();
  await page.getByPlaceholder('Filter by custom parameter groups').fill(names.parameterGroup);
  await page.getByRole('checkbox', { name: `Select ${names.parameterGroup}` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Compare' }).click();
  await page.getByRole('heading', { level: 1, name: 'Compare parameter groups' }).waitFor();
  const comparison = page.getByRole('table', { name: 'Compared parameters' });
  await comparison
    .getByRole('row')
    .filter({ hasText: PARAMETER_NAME })
    .getByText(PARAMETER_VALUE, { exact: true })
    .waitFor();
  await screenshot(page, 'compare-parameter-groups');
  await page.getByRole('checkbox', { name: 'Show only differences' }).uncheck();
  await page.getByRole('button', { name: 'Next page' }).waitFor();
  log('Compared the parameter group with the defaults of its family');
}

async function tagOptionGroup(page) {
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByText('This option group has no tags.').waitFor();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByRole('textbox', { name: 'Key' }).fill('team');
  await dialog.getByRole('textbox', { name: 'Value' }).fill('data');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Successfully updated the tags of ${names.optionGroup}.`);
  await page.getByRole('row').filter({ hasText: 'team' }).getByText('data').waitFor();
  await screenshot(page, 'option-group-tags');
  log('Tagged the option group');
}

async function createOptionGroup(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/option-groups/create`,
    page.getByRole('heading', { name: 'Create option group' }),
  );
  await page.getByRole('textbox', { name: 'Name' }).fill(names.optionGroup);
  await page.getByRole('textbox', { name: 'Description' }).fill('Playground smoke test');
  await choose(page, /^Engine/, ['mysql']);
  await choose(page, /^Major engine version/, ['8.0']);
  await screenshot(page, 'create-option-group');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: names.optionGroup }).waitFor();
  await page.getByText('This option group has no options.').waitFor();
  await screenshot(page, 'option-group-details');
  log('Created the option group');
}

/** Adds both options of MySQL, changes them and deletes one. */
async function changeOptions(page) {
  await page.getByRole('tab', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add option' }).waitFor();
  await choose(page, /^Option name/, [/MEMCACHED/]);
  await page.getByRole('spinbutton', { name: 'Port' }).fill('11300');
  await screenshot(page, 'add-option');
  await page.getByRole('button', { name: 'Add option' }).click();
  await expectFlash(page, `Successfully added MEMCACHED to ${names.optionGroup}.`);
  await page.getByRole('row').filter({ hasText: 'MEMCACHED' }).getByText('11300').waitFor();

  await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add option' }).waitFor();
  await choose(page, /^Option name/, [/MARIADB_AUDIT_PLUGIN/]);
  await page.getByRole('textbox', { name: 'SERVER_AUDIT_FILE_ROTATIONS' }).fill('101');
  await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByText('Enter a value from 0 to 100.').waitFor();
  await page.getByRole('textbox', { name: 'SERVER_AUDIT_FILE_ROTATIONS' }).fill('20');
  await screenshot(page, 'add-option-settings');
  await page.getByRole('button', { name: 'Add option' }).click();
  await expectFlash(page, `Successfully added MARIADB_AUDIT_PLUGIN to ${names.optionGroup}.`);
  await page.getByText('SERVER_AUDIT_FILE_ROTATIONS: 20').waitFor();
  log('Added two options to the option group');

  await page.getByRole('checkbox', { name: 'Select MEMCACHED' }).check();
  await page.getByRole('button', { name: 'Modify option' }).click();
  await page.getByRole('heading', { level: 1, name: 'Modify option' }).waitFor();
  await choose(page, /^Installed options/, [/MARIADB_AUDIT_PLUGIN/]);
  await page.getByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' }).fill('rdsadmin');
  await screenshot(page, 'modify-option');
  await page.getByRole('button', { name: 'Modify option' }).click();
  await expectFlash(page, `Successfully modified MARIADB_AUDIT_PLUGIN of ${names.optionGroup}.`);
  await page.getByText('SERVER_AUDIT_EXCL_USERS: rdsadmin').waitFor();
  await page.getByText('SERVER_AUDIT_FILE_ROTATIONS: 20').waitFor();
  await screenshot(page, 'option-group-options');

  await page.getByRole('checkbox', { name: 'Select MEMCACHED' }).check();
  await page.getByRole('button', { name: 'Delete option' }).click();
  await confirmDelete(page, 'Delete option');
  await expectFlash(page, `Successfully deleted MEMCACHED from ${names.optionGroup}.`);
  await page.getByRole('checkbox', { name: 'Select MEMCACHED' }).waitFor({ state: 'detached' });
  log('Modified one option and deleted the other');
}

async function confirmDelete(page, dialogName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function deleteEverything(page) {
  await openPage(
    page,
    `${BASE_URL}/rds/parameter-groups`,
    page.getByRole('link', { name: names.parameterGroupCopy }),
  );
  await page.getByPlaceholder('Filter by custom parameter groups').fill(suffix);
  for (const name of [
    names.parameterGroup,
    names.parameterGroupCopy,
    names.clusterParameterGroup,
  ]) {
    await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  }
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await confirmDelete(page, 'Delete 3 parameter groups?');
  await expectFlash(page, 'Successfully deleted 3 parameter groups.');
  await page.getByRole('link', { name: names.parameterGroup }).waitFor({ state: 'detached' });

  await openPage(
    page,
    `${BASE_URL}/rds/subnet-groups`,
    page.getByRole('link', { name: names.subnetGroup }),
  );
  await page.getByRole('checkbox', { name: `Select ${names.subnetGroup}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDelete(page, 'Delete DB subnet group?');
  await expectFlash(page, `Successfully deleted DB subnet group ${names.subnetGroup}.`);
  await page.getByRole('link', { name: names.subnetGroup }).waitFor({ state: 'detached' });

  await openPage(
    page,
    `${BASE_URL}/rds/option-groups`,
    page.getByPlaceholder('Filter by option groups'),
  );
  await page.getByPlaceholder('Filter by option groups').fill(names.optionGroup);
  await page.getByRole('checkbox', { name: `Select ${names.optionGroup}` }).check();
  await page.getByRole('button', { name: 'Delete option group' }).click();
  await confirmDelete(page, 'Delete option group?');
  await expectFlash(page, `Successfully deleted option group ${names.optionGroup}.`);
  await page.getByText('No option groups found').or(page.getByText('No matches')).first().waitFor();
  log('Deleted every group through the UI');
}

/** Removes anything named with the area prefix that a failed run may have left. */
async function sweep() {
  const leftovers = [];
  const subnetGroups = (await api('GET', '/rds/subnet-groups'))?.subnetGroups ?? [];
  for (const group of subnetGroups.filter((item) => item.name.startsWith(NAME_PREFIX))) {
    leftovers.push(group.name);
    await api('DELETE', `/rds/subnet-groups/${encodeURIComponent(group.name)}`).catch(() => {});
  }
  for (const prefix of ['parameter-groups', 'cluster-parameter-groups']) {
    const groups = (await api('GET', `/rds/${prefix}`))?.parameterGroups ?? [];
    for (const group of groups.filter((item) => item.name.startsWith(NAME_PREFIX))) {
      leftovers.push(group.name);
      await api('DELETE', `/rds/${prefix}/${encodeURIComponent(group.name)}`).catch(() => {});
    }
  }
  const optionGroups = (await api('GET', '/rds/option-groups'))?.optionGroups ?? [];
  for (const group of optionGroups.filter((item) => item.name.startsWith(NAME_PREFIX))) {
    leftovers.push(group.name);
    await api('DELETE', `/rds/option-groups/${encodeURIComponent(group.name)}`).catch(() => {});
  }
  if (leftovers.length > 0) log(`Swept leftovers: ${leftovers.join(', ')}`);
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createSubnetGroup(page);
    await editSubnetGroup(page);
    await createParameterGroup(
      page,
      names.parameterGroup,
      'PostgreSQL',
      PARAMETER_FAMILY,
      'DB Parameter Group',
    );
    await createParameterGroup(
      page,
      names.clusterParameterGroup,
      'Aurora PostgreSQL',
      'aurora-postgresql17',
      'DB Cluster Parameter Group',
    );
    await editParameter(page);
    await copyParameterGroup(page);
    await compareWithDefaults(page);
    await createOptionGroup(page);
    await tagOptionGroup(page);
    await changeOptions(page);
    await deleteEverything(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await sweep().catch((error) => problems.push(`sweep failed: ${error.message}`));
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(`[rds-groups smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  log('All checks passed');
}

await main();
