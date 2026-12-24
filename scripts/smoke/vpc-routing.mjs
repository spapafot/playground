// Browser smoke test for the VPC subnet, route table and internet gateway screens. Needs the
// API, the web dev server and the emulator running. Usage: node scripts/smoke/vpc-routing.mjs
// [screenshot directory]. PLAYGROUND_WEB_URL and PLAYGROUND_API_URL point it at other ports
// (defaults http://localhost:5173 and http://127.0.0.1:8787/api). It creates its own VPC in
// 10.220.0.0/16-10.239.0.0/16 through the API and deletes everything it made.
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
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
const FIRST_SECOND_OCTET = 220;
const SECOND_OCTET_COUNT = 20;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'vpc-routing');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-vpc-b-smoke-${suffix}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const vpcCidr = `10.${secondOctet}.0.0/16`;
const subnetCidrs = [`10.${secondOctet}.1.0/24`, `10.${secondOctet}.2.0/24`];
const names = {
  vpc: `${prefix}-vpc`,
  subnets: [`${prefix}-subnet-a`, `${prefix}-subnet-b`],
  gateway: `${prefix}-igw`,
  routeTable: `${prefix}-rtb`,
};

const created = {
  vpcId: '',
  subnetIds: [],
  internetGatewayId: '',
  routeTableId: '',
  mainId: '',
  prefixListId: '',
};
const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function log(message) {
  console.log(`[vpc-routing smoke] ${message}`);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json().catch(() => null);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 400) {
      const request = response.request();
      recordProblem(`API ${request.method()} ${response.url()} -> ${response.status()}`);
    }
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
  const paths = [
    '/vpc/subnets',
    '/vpc/subnets/create',
    '/vpc/route-tables',
    '/vpc/route-tables/create',
    '/vpc/internet-gateways',
    '/vpc/internet-gateways/create',
  ];
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of paths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function expectTitle(page, title) {
  await page.waitForFunction((expected) => globalThis.document.title === expected, title);
}

function heading(page, name) {
  return page.getByRole('heading', { level: 1, name });
}

async function chooseOption(page, selectName, optionName) {
  await page.getByRole('button', { name: selectName }).first().click();
  await page.getByRole('option', { name: optionName }).first().click();
}

async function clickAction(page, actionText) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: actionText, exact: true }).click();
}

async function confirmTyped(page, word, buttonName) {
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(word).fill(word);
  await dialog.getByRole('button', { name: buttonName, exact: true }).click();
}

function lastPathSegment(page) {
  return new URL(page.url()).pathname.split('/').pop() ?? '';
}

async function createVpc() {
  log(`Create the run's VPC ${names.vpc} (${vpcCidr}) through the API`);
  const response = await api('POST', '/vpc/vpcs', {
    name: names.vpc,
    cidrBlock: vpcCidr,
    tags: [],
  });
  created.vpcId = response?.vpc?.vpcId ?? '';
  if (!created.vpcId) throw new Error('POST /vpc/vpcs returned no VPC ID');
  const list = await api('POST', '/vpc/managed-prefix-lists', {
    name: names.routeTable,
    addressFamily: 'IPv4',
    maxEntries: 2,
    entries: [{ cidr: '192.168.0.0/24', description: null }],
  });
  created.prefixListId = list.prefixList.prefixListId;
  const { routeTables = [] } = (await api('GET', `/vpc/route-tables?vpcId=${created.vpcId}`)) ?? {};
  created.mainId = routeTables.find((table) => table.main)?.routeTableId ?? '';
}

async function createSubnets(page) {
  log('Create two subnets');
  await openPage(page, `${BASE_URL}/vpc/subnets`, heading(page, /Subnets/));
  await expectTitle(page, 'Subnets | VPC | us-east-1');
  await page
    .getByRole('link', { name: /^subnet-/ })
    .first()
    .waitFor();
  await screenshot(page, 'subnets-list');
  await page.getByRole('button', { name: 'Create subnet' }).last().click();
  await heading(page, 'Create subnet').waitFor();
  await expectTitle(page, 'Create subnet | VPC | us-east-1');
  await page.getByText('(default)').first().waitFor();
  await chooseOption(page, /^VPC ID/, new RegExp(created.vpcId));
  await page.getByText(vpcCidr).first().waitFor();
  await page.getByRole('textbox', { name: 'Subnet 1 name' }).fill(names.subnets[0]);
  await chooseOption(page, /Subnet 1 Availability Zone/, 'use1-az2 (us-east-1b)');
  await page.getByRole('textbox', { name: 'Subnet 1 IPv4 subnet CIDR block' }).fill(subnetCidrs[0]);
  await page.getByRole('button', { name: 'Add new subnet' }).click();
  await page.getByRole('textbox', { name: 'Subnet 2 name' }).fill(names.subnets[1]);
  await page.getByRole('textbox', { name: 'Subnet 2 IPv4 subnet CIDR block' }).fill(subnetCidrs[1]);
  // Enter in a field must not press a stepper button or submit the page
  await page.getByRole('textbox', { name: 'Subnet 2 IPv4 subnet CIDR block' }).press('Enter');
  await heading(page, 'Create subnet').waitFor();
  await screenshot(page, 'create-subnet');
  await page.getByRole('button', { name: 'Create subnet', exact: true }).last().click();
  await expectFlash(page, 'You have successfully created 2 subnets');
  const { subnets = [] } = (await api('GET', `/vpc/subnets?vpcId=${created.vpcId}`)) ?? {};
  created.subnetIds = names.subnets.map(
    (name) => subnets.find((subnet) => subnet.name === name)?.subnetId ?? '',
  );
  if (created.subnetIds.some((subnetId) => !subnetId)) throw new Error('Subnets were not created');
  await page.getByRole('link', { name: created.subnetIds[1] }).waitFor();
  await screenshot(page, 'subnets-created');
}

async function editSubnetSettings(page) {
  log('Edit subnet settings');
  const [subnetId] = created.subnetIds;
  await page.getByRole('link', { name: subnetId }).click();
  await heading(page, subnetId).waitFor();
  await expectTitle(page, 'Subnet details | VPC | us-east-1');
  await page.getByText('use1-az2 (us-east-1b)').waitFor();
  await clickAction(page, 'Edit subnet settings');
  await heading(page, 'Edit subnet settings').waitFor();
  await page.getByRole('checkbox', { name: 'Enable auto-assign public IPv4 address' }).check();
  await page.getByRole('radio', { name: 'Resource name' }).check();
  await screenshot(page, 'edit-subnet-settings');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `You have successfully modified the settings for ${subnetId}.`);
  await page.getByText('Resource name').first().waitFor();
  await screenshot(page, 'subnet-detail');
}

async function createAndAttachGateway(page) {
  log(`Create internet gateway ${names.gateway} and attach it`);
  await openPage(page, `${BASE_URL}/vpc/internet-gateways`, heading(page, /Internet gateways/));
  await expectTitle(page, 'Internet gateways | VPC | us-east-1');
  await page.getByRole('link', { name: /^igw-/ }).first().waitFor();
  await screenshot(page, 'internet-gateways-list');
  await page.getByRole('button', { name: 'Create internet gateway' }).last().click();
  await heading(page, 'Create internet gateway').waitFor();
  await page.getByPlaceholder('my-internet-gateway-01').fill(names.gateway);
  await page.getByRole('button', { name: 'Create internet gateway', exact: true }).last().click();
  await expectFlash(page, 'The following internet gateway was created:');
  await page.getByText('Detached').first().waitFor();
  created.internetGatewayId = lastPathSegment(page);
  await screenshot(page, 'internet-gateway-created');
  await page.getByRole('button', { name: 'Attach to a VPC' }).click();
  await heading(page, `Attach to VPC (${created.internetGatewayId})`).waitFor();
  await expectTitle(page, 'Attach to VPC | VPC | us-east-1');
  await chooseOption(page, /Available VPCs/, new RegExp(created.vpcId));
  await screenshot(page, 'attach-internet-gateway');
  await page.getByRole('button', { name: 'Attach internet gateway' }).click();
  await expectFlash(
    page,
    `Internet gateway ${created.internetGatewayId} successfully attached to ${created.vpcId}`,
  );
  await page.getByText('Attached').first().waitFor();
}

async function createRouteTableWithRoute(page) {
  log(`Create route table ${names.routeTable} and route 0.0.0.0/0 to the gateway`);
  await openPage(page, `${BASE_URL}/vpc/route-tables`, heading(page, /Route tables/));
  await expectTitle(page, 'Route tables | VPC | us-east-1');
  await page.getByRole('link', { name: /^rtb-/ }).first().waitFor();
  await screenshot(page, 'route-tables-list');
  await page.getByRole('button', { name: 'Create route table' }).last().click();
  await heading(page, 'Create route table').waitFor();
  await page.getByPlaceholder('my-route-table-01').fill(names.routeTable);
  // No VPC is preselected: the user chooses one
  await chooseOption(page, /^VPC/, new RegExp(created.vpcId));
  await page.getByRole('button', { name: 'Create route table', exact: true }).last().click();
  await expectFlash(page, 'was created successfully.');
  created.routeTableId = lastPathSegment(page);
  await heading(page, created.routeTableId).waitFor();
  await page.getByRole('table', { name: 'Routes' }).getByText('local').waitFor();
  await page.getByRole('button', { name: 'Edit routes' }).click();
  await heading(page, 'Edit routes').waitFor();
  await page.getByRole('button', { name: 'Add route' }).click();
  await page.getByRole('combobox', { name: 'Route 2 destination' }).fill('0.0.0.0/0');
  await chooseOption(page, /Route 2 target type/, /^Internet Gateway/);
  await chooseOption(page, /Route 2 target (?!type)/, new RegExp(created.internetGatewayId));
  await page.getByRole('button', { name: 'Add route' }).click();
  await page.getByRole('combobox', { name: 'Route 3 destination' }).click();
  await page.getByRole('option', { name: new RegExp(created.prefixListId) }).waitFor();
  await screenshot(page, 'edit-routes-destinations');
  await page.getByRole('option', { name: new RegExp(created.prefixListId) }).click();
  await chooseOption(page, /Route 3 target type/, /^Internet Gateway/);
  await chooseOption(page, /Route 3 target (?!type)/, new RegExp(created.internetGatewayId));
  await screenshot(page, 'edit-routes');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Updated routes for ${created.routeTableId} successfully.`);
  await page
    .getByRole('table', { name: 'Routes' })
    .getByRole('link', { name: created.internetGatewayId })
    .first()
    .waitFor();
  await page.getByRole('link', { name: created.prefixListId }).waitFor();
  await screenshot(page, 'route-table-routes');
}

async function saveEdgeAssociation(page, isAssociated) {
  await page.getByRole('button', { name: 'Edit edge associations' }).click();
  await heading(page, 'Edit edge associations').waitFor();
  await page
    .getByRole('checkbox', { name: `Select ${created.internetGatewayId}` })
    .setChecked(isAssociated);
  await screenshot(page, `edit-edge-associations-${isAssociated ? 'add' : 'remove'}`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(
    page,
    `You have successfully updated edge associations for ${created.routeTableId}.`,
  );
}

async function editEdgeAssociations(page) {
  log('Associate the internet gateway with the route table, then release it');
  await page.getByRole('tab', { name: 'Edge associations' }).click();
  await saveEdgeAssociation(page, true);
  await page
    .getByRole('table', { name: 'Edge associations' })
    .getByRole('link', { name: created.internetGatewayId })
    .waitFor();
  await screenshot(page, 'route-table-edge-associations');
  await saveEdgeAssociation(page, false);
  await page.getByText('No gateway uses this route table.').waitFor();
}

async function associateSubnets(page) {
  log('Associate both subnets, then move the second back to the main table');
  await page.getByRole('tab', { name: 'Subnet associations' }).click();
  await page.getByRole('button', { name: 'Edit subnet associations' }).click();
  await heading(page, 'Edit subnet associations').waitFor();
  for (const subnetId of created.subnetIds) {
    await page.getByRole('checkbox', { name: `Select ${subnetId}` }).check();
  }
  await screenshot(page, 'edit-subnet-associations');
  await page.getByRole('button', { name: 'Save associations' }).click();
  await expectFlash(
    page,
    `You have successfully updated subnet associations for ${created.routeTableId}.`,
  );
  await page.getByRole('link', { name: created.subnetIds[1] }).first().waitFor();
  await screenshot(page, 'route-table-associations');

  await openPage(
    page,
    `${BASE_URL}/vpc/subnets/${created.subnetIds[1]}`,
    heading(page, created.subnetIds[1]),
  );
  await page
    .getByText('Yes (public)')
    .waitFor({ state: 'detached' })
    .catch(() => {});
  await clickAction(page, 'Replace route table');
  await heading(page, 'Edit route table association').waitFor();
  await chooseOption(page, /Route table ID/, new RegExp(created.mainId));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'You have successfully changed the route table association');
  await page
    .getByRole('link', { name: new RegExp(created.mainId) })
    .first()
    .waitFor();
}

async function setMainAndBack(page) {
  log('Set the new table as main, then the original one again');
  await openPage(page, `${BASE_URL}/vpc/route-tables`, heading(page, /Route tables/));
  await page.getByRole('radio', { name: `Select ${created.routeTableId}` }).check();
  await clickAction(page, 'Set main route table');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expectFlash(page, `${created.routeTableId} is now the main route table`);
  await page.getByRole('radio', { name: `Select ${created.mainId}` }).check();
  await clickAction(page, 'Set main route table');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expectFlash(page, `${created.mainId} is now the main route table`);
  await screenshot(page, 'route-tables-main-restored');
}

async function deleteRouteTable(page) {
  log('Clear the associations and delete the route table');
  await openPage(
    page,
    `${BASE_URL}/vpc/route-tables/${created.routeTableId}/edit-subnet-associations`,
    heading(page, 'Edit subnet associations'),
  );
  await page.getByRole('checkbox', { name: `Select ${created.subnetIds[0]}` }).waitFor();
  await page.getByRole('checkbox', { name: `Select ${created.subnetIds[0]}` }).uncheck();
  await page.getByRole('button', { name: 'Save associations' }).click();
  await expectFlash(page, 'You have successfully updated subnet associations');
  await clickAction(page, 'Delete route table');
  await confirmTyped(page, 'delete', 'Delete');
  await expectFlash(page, `Successfully deleted route table ${created.routeTableId}`);
  await heading(page, /Route tables/).waitFor();
  created.routeTableId = '';
}

async function detachAndDeleteGateway(page) {
  log('Detach and delete the internet gateway');
  await openPage(
    page,
    `${BASE_URL}/vpc/internet-gateways/${created.internetGatewayId}`,
    heading(page, created.internetGatewayId),
  );
  await page.getByText('Attached').first().waitFor();
  await clickAction(page, 'Detach from VPC');
  await confirmTyped(page, 'detach', 'Detach internet gateway');
  await expectFlash(page, `successfully detached from ${created.vpcId}`);
  await page.getByText('Detached').first().waitFor();
  await clickAction(page, 'Delete internet gateway');
  await confirmTyped(page, 'delete', 'Delete internet gateway');
  await expectFlash(page, `Successfully deleted internet gateway ${created.internetGatewayId}`);
  await heading(page, /Internet gateways/).waitFor();
  created.internetGatewayId = '';
}

async function deleteSubnets(page) {
  log('Delete both subnets');
  await openPage(page, `${BASE_URL}/vpc/subnets?vpcId=${created.vpcId}`, heading(page, /Subnets/));
  for (const subnetId of created.subnetIds) {
    await page.getByRole('checkbox', { name: `Select ${subnetId}` }).check();
  }
  await clickAction(page, 'Delete subnet');
  await screenshot(page, 'delete-subnets');
  await confirmTyped(page, 'delete', 'Delete');
  await expectFlash(page, 'Successfully deleted 2 subnets');
  created.subnetIds = [];
}

async function cleanUp() {
  if (created.internetGatewayId) {
    await api('DELETE', `/vpc/internet-gateways/${created.internetGatewayId}/attachment`).catch(
      () => {},
    );
    await api('DELETE', `/vpc/internet-gateways/${created.internetGatewayId}`).catch(() => {});
  }
  if (created.routeTableId && created.mainId) {
    await api('POST', `/vpc/route-tables/${created.mainId}/main`).catch(() => {});
    const path = `/vpc/route-tables/${created.routeTableId}`;
    const table = await api('GET', path).catch(() => null);
    await api('PUT', `${path}/subnet-associations`, {
      subnetIds: [],
      previousSubnetIds: table?.routeTable.subnetAssociations.map(({ subnetId }) => subnetId) ?? [],
    }).catch(() => {});
    await api('DELETE', `/vpc/route-tables/${created.routeTableId}`).catch(() => {});
  }
  for (const subnetId of created.subnetIds.filter(Boolean)) {
    await api('DELETE', `/vpc/subnets/${subnetId}`).catch(() => {});
  }
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`).catch(() => {});
  if (created.prefixListId) {
    await api('DELETE', `/vpc/managed-prefix-lists/${created.prefixListId}`).catch(() => {});
  }
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await createVpc();
    await createSubnets(page);
    await editSubnetSettings(page);
    await createAndAttachGateway(page);
    await createRouteTableWithRoute(page);
    await editEdgeAssociations(page);
    await associateSubnets(page);
    await setMainAndBack(page);
    await deleteRouteTable(page);
    await detachAndDeleteGateway(page);
    await deleteSubnets(page);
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
  await cleanUp();
}

if (problems.length > 0) {
  console.error(`[vpc-routing smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
