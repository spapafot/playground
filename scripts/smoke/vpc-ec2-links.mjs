// Browser smoke test for the EC2 pages that link VPC and subnet IDs to the VPC console: the EC2
// dashboard's Default VPC, the security group list and detail, and the network interface list.
// Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/vpc-ec2-links.mjs [screenshot directory]
// PLAYGROUND_WEB_URL and PLAYGROUND_API_URL point it at other ports (defaults http://localhost:5173
// and http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const VIEWPORT = { width: 1440, height: 1000 };
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'vpc-ec2-links');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const interfaceDescription = `lc-vpc-links-smoke-${suffix}`;

const created = { networkInterfaceId: '' };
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
  console.log(`[vpc-ec2-links smoke] ${message}`);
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
  const paths = ['/ec2/dashboard', '/ec2/security-groups', '/ec2/network-interfaces', '/vpc/vpcs'];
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

/** Clicks the link and checks that the VPC page for that ID opened. */
async function followToVpcPage(page, link, expectedPath, resourceId, label) {
  await link.click();
  await page.waitForURL((url) => url.pathname === expectedPath);
  await page.getByRole('heading', { level: 1, name: resourceId }).first().waitFor();
  await screenshot(page, label);
  log(`${label}: opened ${expectedPath}`);
}

async function dashboardDefaultVpc(page, defaultVpcId) {
  await openPage(
    page,
    `${BASE_URL}/ec2/dashboard`,
    page.getByRole('heading', { name: 'Default VPC' }),
  );
  const link = page.getByRole('link', { name: defaultVpcId, exact: true });
  await followToVpcPage(page, link, `/vpc/vpcs/${defaultVpcId}`, defaultVpcId, 'dashboard-vpc');
}

async function securityGroupLinks(page, defaultVpcId, groupId) {
  await openPage(
    page,
    `${BASE_URL}/ec2/security-groups`,
    page.getByRole('link', { name: groupId, exact: true }),
  );
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: groupId }) });
  await followToVpcPage(
    page,
    row.getByRole('link', { name: defaultVpcId, exact: true }),
    `/vpc/vpcs/${defaultVpcId}`,
    defaultVpcId,
    'security-group-list-vpc',
  );

  await openPage(
    page,
    `${BASE_URL}/ec2/security-groups/${groupId}`,
    page.getByRole('heading', { name: 'Details' }),
  );
  await followToVpcPage(
    page,
    page.getByRole('link', { name: defaultVpcId, exact: true }).first(),
    `/vpc/vpcs/${defaultVpcId}`,
    defaultVpcId,
    'security-group-detail-vpc',
  );
}

async function networkInterfaceLinks(page, subnetId) {
  const { networkInterface } = await api('POST', '/ec2/network-interfaces', {
    subnetId,
    description: interfaceDescription,
  });
  created.networkInterfaceId = networkInterface.networkInterfaceId;
  await openPage(
    page,
    `${BASE_URL}/ec2/network-interfaces`,
    page.getByRole('link', { name: created.networkInterfaceId, exact: true }),
  );
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: created.networkInterfaceId }) });
  await followToVpcPage(
    page,
    row.getByRole('link', { name: subnetId, exact: true }),
    `/vpc/subnets/${subnetId}`,
    subnetId,
    'network-interface-subnet',
  );
}

async function cleanUp() {
  if (created.networkInterfaceId) {
    await api('DELETE', `/ec2/network-interfaces/${created.networkInterfaceId}`).catch(() => {});
  }
}

async function run() {
  const { vpcs } = await api('GET', '/ec2/network/vpcs');
  const defaultVpc = vpcs.find((vpc) => vpc.isDefault);
  if (!defaultVpc) throw new Error('The emulator has no default VPC');
  const { subnets } = await api('GET', `/ec2/network/subnets?vpcId=${defaultVpc.vpcId}`);
  const { securityGroups } = await api(
    'GET',
    `/ec2/network/security-groups?vpcId=${defaultVpc.vpcId}`,
  );
  const defaultGroup = securityGroups.find((group) => group.groupName === 'default');
  if (!subnets[0] || !defaultGroup) throw new Error('The default VPC has no subnet or group');

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await dashboardDefaultVpc(page, defaultVpc.vpcId);
    await securityGroupLinks(page, defaultVpc.vpcId, defaultGroup.groupId);
    await networkInterfaceLinks(page, subnets[0].subnetId);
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
  console.error(`[vpc-ec2-links smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
