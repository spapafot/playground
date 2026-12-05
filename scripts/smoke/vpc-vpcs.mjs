// Browser smoke test for the VPC area "Your VPCs": the list with its split panel, Create VPC
// ("VPC only" and "VPC and more" with the Preview and the workflow page), VPC details with the
// resource map, Edit VPC settings, Attach internet gateway, Manage tags and Delete VPC. Needs the
// API, the web dev server and the emulator running.
// Usage: node scripts/smoke/vpc-vpcs.mjs [screenshot directory]
// PLAYGROUND_WEB_URL and PLAYGROUND_API_URL point it at other ports (defaults http://localhost:5173
// and http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 30_000;
const VIEWPORT = { width: 1440, height: 1000 };
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
const HOVER_SETTLE_MS = 300;
// This area's resources: lc-vpc-a- names, blocks from 10.200.0.0/16 to 10.219.0.0/16
const VPC_ONLY_CIDR = '10.212.0.0/16';
const VPC_AND_MORE_CIDR = '10.213.0.0/16';

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'vpc-vpcs');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-vpc-a-smoke-${suffix}`;
const vpcOnlyName = `${prefix}-only`;
const internetGatewayName = `${prefix}-igw`;

const created = { vpcIds: new Set(), internetGatewayId: '' };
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
  console.log(`[vpc-vpcs smoke] ${message}`);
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
  await page.screenshot({ path: path.join(screenshotDirectory, fileName), fullPage: true });
}

function watchForProblems(page) {
  page.on('console', (message) => {
    if (message.type() === 'error') recordProblem(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => recordProblem(`page error: ${error.message}`));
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
  const paths = ['/vpc/vpcs', '/vpc/vpcs/create', '/vpc/vpcs/create?mode=more'];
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

function heading(page, name, level = 1) {
  return page.getByRole('heading', { level, name });
}

async function clickAction(page, actionText) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: actionText, exact: true }).click();
}

function vpcIdFromUrl(page) {
  return decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
}

/** Hovers a resource map node so the screenshot shows its highlighted chain. */
async function hoverNode(page, label) {
  await page.getByRole('button', { name: label }).first().hover();
  await page.waitForTimeout(HOVER_SETTLE_MS);
}

async function yourVpcs(page) {
  log('Your VPCs with the default VPC in the split panel');
  await openPage(page, `${BASE_URL}/vpc/vpcs`, heading(page, /Your VPCs/));
  await expectTitle(page, 'Your VPCs | VPC | us-east-1');
  await page.getByPlaceholder('Filter VPCs by attribute or tag').waitFor();
  const defaultVpcRadio = page.getByRole('radio', { name: /^Select vpc-/ }).first();
  await defaultVpcRadio.click();
  await page.getByRole('heading', { level: 2, name: /Resource map/ }).waitFor();
  await page.getByRole('heading', { level: 4, name: /^Subnets \(/ }).waitFor();
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  const deleteItem = page.getByRole('menuitem', { name: /Delete VPC/ });
  if ((await deleteItem.getAttribute('aria-disabled')) !== 'true') {
    throw new Error('Delete VPC is not disabled for the default VPC');
  }
  await page.keyboard.press('Escape');
  await screenshot(page, 'your-vpcs-split-panel');
}

async function createVpcOnly(page) {
  log(`Create VPC "VPC only" ${vpcOnlyName}`);
  await page.getByRole('button', { name: 'Create VPC', exact: true }).last().click();
  await heading(page, /Create VPC/).waitFor();
  await expectTitle(page, 'Create VPC | VPC | us-east-1');
  await page.getByPlaceholder('my-vpc-01').fill(vpcOnlyName);
  await page.getByPlaceholder('10.0.0.0/24').fill(VPC_ONLY_CIDR);
  await page.getByText('Monitor mode', { exact: true }).click();
  await page.getByRole('button', { name: 'Add tag' }).click();
  await page.getByPlaceholder('Enter key').fill('team');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot(page, 'create-vpc-only');
  await page.getByRole('button', { name: 'Create VPC', exact: true }).last().click();
  await expectFlash(page, `/ ${vpcOnlyName}`);
  await page.getByRole('heading', { level: 2, name: /Details/ }).waitFor();
  const vpcId = vpcIdFromUrl(page);
  created.vpcIds.add(vpcId);
  await expectTitle(page, 'VPC details | VPC | us-east-1');
  await page.getByText('Monitor', { exact: true }).waitFor();
  return vpcId;
}

async function editSettings(page, vpcId) {
  log('Edit VPC settings: turn on DNS hostnames');
  await clickAction(page, 'Edit VPC settings');
  await heading(page, 'Edit VPC settings').waitFor();
  await page.getByRole('checkbox', { name: 'Enable DNS hostnames' }).check();
  await screenshot(page, 'edit-vpc-settings');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `You have successfully modified the settings for ${vpcId}.`);
  const { vpc } = await api('GET', `/vpc/vpcs/${vpcId}`);
  if (!vpc.dnsHostnames) throw new Error('DNS hostnames did not turn on');
}

async function attachInternetGateway(page, vpcId) {
  log('Attach internet gateway from the VPC');
  const { internetGateway } = await api('POST', '/vpc/internet-gateways', {
    name: internetGatewayName,
  });
  created.internetGatewayId = internetGateway.internetGatewayId;
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Attach', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Internet gateway', exact: true }).click();
  await heading(page, 'Attach internet gateway').waitFor();
  await page
    .getByRole('button', { name: /Internet gateway/ })
    .first()
    .click();
  await page.getByRole('option', { name: new RegExp(internetGatewayName) }).click();
  await screenshot(page, 'attach-internet-gateway');
  await page.getByRole('button', { name: 'Attach internet gateway', exact: true }).click();
  await expectFlash(
    page,
    `Internet gateway ${created.internetGatewayId} successfully attached to ${vpcId}`,
  );
  await page.getByRole('button', { name: internetGatewayName }).waitFor();
}

async function manageTags(page) {
  log('Manage tags on the Tags tab');
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').last().fill('stage');
  await dialog.getByPlaceholder('Enter value').last().fill('smoke');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('rowheader', { name: 'stage', exact: true }).waitFor();
  await screenshot(page, 'vpc-tags');
}

async function deleteFromDetails(page, vpcId) {
  log(`Delete VPC ${vpcId} from its details page`);
  await clickAction(page, 'Delete VPC');
  const dialog = page.getByRole('dialog');
  await dialog.getByText(/internet gateway \(detached and deleted\)/).waitFor();
  await screenshot(page, 'delete-vpc');
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted VPC ${vpcId}`);
  await heading(page, /Your VPCs/).waitFor();
  created.vpcIds.delete(vpcId);
  created.internetGatewayId = '';
}

async function createVpcAndMore(page) {
  log(`Create VPC "VPC and more" ${prefix}`);
  await openPage(page, `${BASE_URL}/vpc/vpcs/create?mode=more`, heading(page, /Create VPC/));
  await page.getByRole('textbox', { name: 'Name tag auto-generation value' }).fill(prefix);
  await page.getByRole('textbox', { name: 'IPv4 CIDR block' }).fill(VPC_AND_MORE_CIDR);
  await page.getByRole('button', { name: 'Zonal', exact: true }).click();
  await page.getByRole('button', { name: `${prefix}-igw` }).waitFor();
  await hoverNode(page, new RegExp(`${prefix}-subnet-private1-us-east-1a`));
  await screenshot(page, 'create-vpc-and-more-preview');
  await page.getByRole('button', { name: 'Create VPC', exact: true }).last().click();
  await heading(page, 'Create VPC workflow').waitFor({ timeout: STEP_TIMEOUT_MS });
  await expectTitle(page, 'Create VPC workflow | VPC | us-east-1');
  await page.getByText('Success', { exact: true }).first().waitFor();
  await screenshot(page, 'create-vpc-workflow');
  await page.getByRole('button', { name: 'View VPC' }).click();
  await page.getByRole('heading', { level: 2, name: /Details/ }).waitFor();
  const vpcId = vpcIdFromUrl(page);
  created.vpcIds.add(vpcId);
  await page.getByRole('heading', { level: 4, name: 'Subnets (4)' }).waitFor();
  await page.getByRole('heading', { level: 4, name: 'Network Connections (4)' }).waitFor();
  await page.getByRole('checkbox', { name: 'Show all details' }).check();
  await hoverNode(page, new RegExp(`${prefix}-rtb-private2-us-east-1b`));
  await screenshot(page, 'vpc-resource-map');
  return vpcId;
}

async function deleteFromList(page, vpcId) {
  log(`Delete VPC ${vpcId} from the list (cascade with NAT gateways)`);
  await openPage(page, `${BASE_URL}/vpc/vpcs`, page.getByRole('link', { name: vpcId }));
  await page.getByRole('radio', { name: `Select ${vpcId}` }).click();
  await clickAction(page, 'Delete VPC');
  const dialog = page.getByRole('dialog');
  await dialog.getByText('2 NAT gateways').waitFor();
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted VPC ${vpcId}`);
  created.vpcIds.delete(vpcId);
  await screenshot(page, 'your-vpcs-after-delete');
}

async function cleanUp() {
  for (const vpcId of created.vpcIds) {
    await api('DELETE', `/vpc/vpcs/${vpcId}`).catch((error) => log(`Cleanup: ${error.message}`));
  }
  if (created.internetGatewayId) {
    await api('DELETE', `/vpc/internet-gateways/${created.internetGatewayId}`).catch(() => {});
  }
  // NAT gateways keep their Elastic IPs; release the ones this run allocated
  const { addresses = [] } = (await api('GET', '/ec2/elastic-ips').catch(() => null)) ?? {};
  for (const address of addresses) {
    const name = address.name ?? address.tags?.find((tag) => tag.key === 'Name')?.value ?? '';
    if (name.startsWith(prefix)) {
      await api('DELETE', `/ec2/elastic-ips/${address.allocationId}`).catch(() => {});
    }
  }
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await yourVpcs(page);
    const vpcOnlyId = await createVpcOnly(page);
    await editSettings(page, vpcOnlyId);
    await attachInternetGateway(page, vpcOnlyId);
    await manageTags(page);
    await deleteFromDetails(page, vpcOnlyId);
    const vpcAndMoreId = await createVpcAndMore(page);
    await deleteFromList(page, vpcAndMoreId);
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
  console.error(`[vpc-vpcs smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
