// Browser smoke test for the Lightsail containers area. Needs the API, the web dev server and the
// emulator. It creates a container service with a first deployment in the form, waits for it to
// run, opens every tab, deploys a second version, changes the capacity and the custom domains,
// disables and enables the service and deletes it. The service, its certificate and the DNS zone
// are deleted again through the API, also when a step fails.
// Usage: node scripts/smoke/lightsail-containers.mjs [screenshot directory]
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

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lightsail-containers');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const serviceName = `lc-ls-cs-smoke-${suffix}`;
const servicePath = `/lightsail/containers/${encodeURIComponent(serviceName)}`;
const zoneName = `${serviceName}.dev`;
const certificateName = serviceName;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lightsail-containers smoke] ${message}`);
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
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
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
      '/lightsail/containers',
      '/lightsail/containers/create',
      `${servicePath}?tab=capacity`,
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

async function openTab(page, label, readyLocator) {
  await page.getByRole('tab', { name: label }).click();
  await readyLocator.waitFor();
}

async function waitForState(page, stateText) {
  await page.getByText(stateText, { exact: true }).first().waitFor();
}

// The slider's range input is transparent under its drawn thumb, so it is moved by keyboard
async function setScale(page, scale) {
  const slider = page.getByRole('slider', { name: 'Scale' });
  await slider.focus();
  await page.keyboard.press('Home');
  for (let step = 1; step < scale; step += 1) await page.keyboard.press('ArrowRight');
}

async function createServiceInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/containers/create`,
    page.getByRole('heading', { level: 1, name: 'Create a container service' }),
  );
  await page
    .getByText('You are creating this container service in Virginia, all zones (us-east-1)')
    .waitFor();
  await page.getByRole('radio', { name: /Nano/ }).click();
  await setScale(page, 2);
  await page.getByText('Nano (512 MB RAM, 0.25 vCPUs) × 2 nodes').waitFor();
  await page.getByText('Your container service will cost $ 14 USD per month.').first().waitFor();

  await page.getByRole('button', { name: 'Set up deployment' }).click();
  await page.getByRole('textbox', { name: 'Container name' }).fill('web');
  await page.getByRole('textbox', { name: 'Image' }).fill('nginx:latest');
  await page
    .getByRole('textbox', { name: 'Launch command - optional' })
    .fill('nginx -g "daemon off;"');
  await page.getByRole('button', { name: 'Add environment variable' }).click();
  await page.getByRole('textbox', { name: 'Key' }).fill('MODE');
  await page.getByRole('textbox', { name: 'Value' }).fill('smoke');
  await page.getByRole('button', { name: 'Add open port' }).click();
  await page.getByRole('spinbutton', { name: 'Port' }).fill('80');
  await page.getByRole('button', { name: /^Container/ }).click();
  await page.getByRole('option', { name: 'web' }).click();
  await page.getByRole('textbox', { name: 'Health check path' }).fill('/health');
  await page.getByRole('textbox', { name: 'Container service name' }).fill(serviceName);
  await screenshot(page, 'create-form');
  await page.getByRole('button', { name: 'Create container service' }).click();
  await expectFlash(page, `Created the container service ${serviceName}.`);
  await page.getByRole('heading', { level: 1, name: serviceName }).waitFor();
  await waitForState(page, 'Running');
  await page.getByText('Version 1', { exact: true }).waitFor();
  await screenshot(page, 'deployments-tab');
  log('Created the service with a first deployment in the form; it runs');
}

async function checkTabs(page) {
  await page.getByText('No container runtime in the emulator').waitFor();
  await page.getByText('nginx -g "daemon off;"').waitFor();
  await page.getByText('MODE=smoke').waitFor();
  await page.getByText('/health', { exact: true }).waitFor();
  await openTab(page, 'Capacity', page.getByRole('heading', { name: 'Change capacity' }));
  await openTab(page, 'Tags', page.getByRole('button', { name: 'Save changes' }));
  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete container service' }));
  await openTab(page, 'Deployments', page.getByRole('heading', { name: 'Current deployment' }));
  log('Deployments, Capacity, Tags and Delete tabs render');
}

async function deploySecondVersion(page) {
  await page.getByRole('button', { name: 'Modify your deployment' }).click();
  await page.getByRole('textbox', { name: 'Image' }).fill('nginx:1.27');
  await page.getByRole('button', { name: 'Save and deploy' }).click();
  await expectFlash(page, `Deploying version 2 of ${serviceName}.`);
  await page.getByText('Version 2', { exact: true }).waitFor();
  await waitForState(page, 'Running');
  await page.getByText('nginx:1.27', { exact: true }).waitFor();
  await page.getByRole('cell', { name: 'Inactive' }).waitFor();
  await screenshot(page, 'second-deployment');
  log('Deployed a second version');
}

async function changeCapacity(page) {
  await openTab(page, 'Capacity', page.getByRole('heading', { name: 'Change capacity' }));
  await page.getByRole('radio', { name: /Small/ }).click();
  await setScale(page, 3);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, `Changing the capacity of ${serviceName}.`);
  await page.getByText('Small (1 GB RAM, 0.5 vCPUs) × 3 nodes').first().waitFor();
  await waitForState(page, 'Running');
  await screenshot(page, 'capacity-tab');
  log('Changed the capacity');
}

/** The emulator issues a certificate only when a DNS zone covers its domains. */
async function createIssuedCertificate() {
  await api('POST', '/lightsail/domains', { domainName: zoneName });
  await api('POST', '/lightsail/certificates', {
    certificateName,
    domainName: zoneName,
    subjectAlternativeNames: [`www.${zoneName}`],
  });
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { certificates } = await api('GET', '/lightsail/certificates');
    if (certificates.some(({ name, status }) => name === certificateName && status === 'ISSUED')) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The certificate was not issued');
}

async function changeCustomDomains(page) {
  await createIssuedCertificate();
  await openTab(page, 'Custom domains', page.getByText('No attached certificates'));
  await page.getByRole('button', { name: 'Attach certificate' }).click();
  const attachDialog = page.getByRole('dialog', { name: 'Attach certificate' });
  await attachDialog.getByRole('button', { name: /^Certificate/ }).click();
  await page.getByRole('option', { name: new RegExp(certificateName) }).click();
  await attachDialog.getByRole('button', { name: 'Attach', exact: true }).click();
  await expectFlash(page, `Attached the certificate ${certificateName} to ${serviceName}.`);

  await page.getByRole('button', { name: 'Add domain assignment' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add domain assignment' });
  const domainField = addDialog.getByRole('combobox', { name: 'Domain name' });
  await domainField.fill(`shop.${zoneName}`);
  await addDialog.getByRole('button', { name: 'Add assignment' }).click();
  await addDialog.getByText(/is not valid for this domain/).waitFor();
  await domainField.fill(`www.${zoneName}`);
  // The open suggestions cover the button
  await page.getByRole('option').last().click();
  await addDialog.getByRole('button', { name: 'Add assignment' }).click();
  await expectFlash(page, `Added www.${zoneName} to ${serviceName}.`);
  await page.getByRole('button', { name: `Remove www.${zoneName}` }).waitFor();
  await screenshot(page, 'custom-domains-tab');

  await page.getByRole('button', { name: `Detach ${certificateName}` }).click();
  const detachDialog = page.getByRole('dialog', { name: `Detach ${certificateName}?` });
  await detachDialog.getByRole('listitem').getByText(`www.${zoneName}`).waitFor();
  await detachDialog.getByRole('button', { name: 'Detach', exact: true }).click();
  await expectFlash(page, `Detached the certificate ${certificateName} from ${serviceName}.`);
  await page.getByText('No custom domains', { exact: true }).waitFor();
  await waitForState(page, 'Running');
  log('Attached a certificate, assigned a domain and detached both');
}

async function disableAndEnable(page) {
  await page.getByRole('button', { name: 'Disable', exact: true }).click();
  await expectFlash(page, `Disabling ${serviceName}.`);
  await waitForState(page, 'Disabled');
  await page.getByRole('button', { name: 'Enable', exact: true }).click();
  await expectFlash(page, `Enabling ${serviceName}.`);
  await waitForState(page, 'Running');
  await page.getByRole('button', { name: 'Disable', exact: true }).waitFor();
  log('Disabled and enabled the service');
}

async function checkListAndDelete(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/containers`,
    page.getByRole('link', { name: serviceName }),
  );
  await page.getByText('Small (1 GB RAM, 0.5 vCPUs) × 3 nodes').first().waitFor();
  await screenshot(page, 'containers-cards');

  await openPage(
    page,
    `${BASE_URL}${servicePath}?tab=delete`,
    page.getByRole('button', { name: 'Delete container service' }),
  );
  await page.getByRole('button', { name: 'Delete container service' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete container service ${serviceName}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the container service ${serviceName}.`);
  await page.getByRole('searchbox', { name: 'Filter by name, location, tag, or type' }).waitFor();
  await page.getByRole('link', { name: serviceName }).waitFor({ state: 'detached' });
  log('Deleted the service');
}

async function cleanUp() {
  const paths = [
    `/lightsail/container-services/${encodeURIComponent(serviceName)}`,
    `/lightsail/certificates/${encodeURIComponent(certificateName)}`,
    `/lightsail/domains/${encodeURIComponent(zoneName)}`,
  ];
  for (const resourcePath of paths) {
    try {
      await api('DELETE', resourcePath);
    } catch (error) {
      // The resource is already gone or was never made
      void error;
    }
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let page;
  try {
    page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createServiceInForm(page);
    await checkTabs(page);
    await deploySecondVersion(page);
    await changeCapacity(page);
    await changeCustomDomains(page);
    await disableAndEnable(page);
    await checkListAndDelete(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
    if (page) await screenshot(page, 'failure').catch(() => {});
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[lightsail-containers smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
