// Browser smoke test for the Lightsail networking area. Needs the API, the web dev server and the
// emulator. It creates a test instance through the API, then through the forms: a static IP
// attached to it (detach, delete), a load balancer (attach the instance, add and attach a TLS
// certificate, change the health check path, delete) and a distribution with the instance as
// origin, a web address and WAF (reset the cache, turn off IPv6, turn on a rule group, move to a
// bucket origin with private access and an error page and back, change to the plan without WAF,
// disable, enable, detach the web address, delete). Everything it makes is deleted again through
// the API, also when a step fails.
// Usage: node scripts/smoke/lightsail-networking.mjs [screenshot directory]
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
const CLEAN_UP_ATTEMPTS = 4;
const POLL_INTERVAL_MS = 250;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lightsail-networking');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const instanceName = `lc-ls-net-web-${suffix}`;
const staticIpName = `lc-ls-net-ip-${suffix}`;
const loadBalancerName = `lc-ls-net-lb-${suffix}`;
const certificateName = `lc-ls-net-cert-${suffix}`;
const distributionName = `lc-ls-net-cdn-${suffix}`;
const bucketName = `lc-ls-net-files-${suffix}`;
const webAddressName = `lc-ls-net-${suffix}`;
const FILTER_LABEL = 'Filter by name, location, tag, or type';

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lightsail-networking smoke] ${message}`);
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
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
}

async function createTestInstance() {
  await api('POST', '/lightsail/instances', {
    instanceNames: [instanceName],
    availabilityZone: 'us-east-1a',
    blueprintId: 'ubuntu_24_04',
    bundleId: 'nano_3_0',
  });
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await api('GET', `/lightsail/instances/${encodeURIComponent(instanceName)}`);
    if (result?.instance?.state === 'running') {
      log(`Created the test instance ${instanceName} through the API`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`the instance ${instanceName} did not reach running`);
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
      '/lightsail/networking',
      '/lightsail/networking/static-ips/create',
      '/lightsail/networking/load-balancers/create',
      '/lightsail/networking/distributions/create',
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

async function chooseOption(page, buttonName, optionName) {
  await page.getByRole('button', { name: buttonName }).click();
  await page.getByRole('option', { name: optionName }).first().click();
}

async function confirmInDialog(page, dialogName, buttonName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await dialog.getByRole('button', { name: buttonName, exact: true }).click();
}

async function checkNetworkingPage(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/networking`,
    page.getByRole('searchbox', { name: FILTER_LABEL }),
  );
  await page
    .getByRole('heading', { name: 'Connect your project!' })
    .or(page.getByRole('table', { name: 'Static IPs' }))
    .first()
    .waitFor();
  await screenshot(page, 'networking');
  log('The Networking page renders');
}

async function staticIpFlow(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/networking/static-ips/create`,
    page.getByRole('heading', { level: 1, name: 'Create a static IP' }),
  );
  await page
    .getByText('You are creating this static IP in Virginia, all zones (us-east-1)')
    .waitFor();
  await page.getByRole('textbox', { name: 'Static IP name' }).fill(staticIpName);
  await page.getByRole('checkbox', { name: 'Attach this static IP to an instance' }).check();
  await chooseOption(page, /^Instance/, new RegExp(`^${instanceName}`));
  await screenshot(page, 'create-static-ip');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(
    page,
    `Created the static IP ${staticIpName} and attached it to ${instanceName}.`,
  );
  await page.getByRole('heading', { level: 1, name: staticIpName }).waitFor();
  await page.getByRole('heading', { name: 'Attached instance' }).waitFor();
  await screenshot(page, 'static-ip-page');
  log('Created a static IP attached to the instance in the form');

  await page.getByRole('button', { name: 'Detach', exact: true }).click();
  await confirmInDialog(page, `Detach ${staticIpName}?`, 'Detach');
  await expectFlash(page, `Detached the static IP ${staticIpName} from ${instanceName}.`);
  await page.getByText('This static IP is not attached to an instance.').waitFor();
  log('Detached the static IP');

  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete static IP' }));
  await page.getByRole('button', { name: 'Delete static IP' }).click();
  await confirmInDialog(page, `Delete static IP ${staticIpName}?`, 'Delete');
  await expectFlash(page, `Deleted the static IP ${staticIpName}.`);
  await page.getByRole('searchbox', { name: FILTER_LABEL }).waitFor();
  log('Deleted the static IP');
}

async function loadBalancerFlow(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/networking/load-balancers/create`,
    page.getByRole('heading', { level: 1, name: 'Create a load balancer' }),
  );
  await page.getByRole('textbox', { name: 'Load balancer name' }).fill(loadBalancerName);
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByRole('textbox', { name: 'Key' }).fill('team');
  await page.getByRole('textbox', { name: 'Value' }).fill('smoke');
  await screenshot(page, 'create-load-balancer');
  await page.getByRole('button', { name: 'Create load balancer' }).click();
  await expectFlash(page, `Created the load balancer ${loadBalancerName}.`);
  await page.getByRole('heading', { level: 1, name: loadBalancerName }).waitFor();
  await page.getByText('Active', { exact: true }).first().waitFor();
  await page.getByText('No traffic in the emulator').waitFor();
  log('Created a load balancer in the form');

  await chooseOption(page, /Attach an instance/, new RegExp(`^${instanceName}`));
  await page.getByRole('button', { name: 'Attach', exact: true }).click();
  await expectFlash(page, `Attached ${instanceName} to ${loadBalancerName}.`);
  const targets = page.getByRole('table', { name: 'Target instances' });
  await targets.getByText('Initial', { exact: true }).waitFor();
  await screenshot(page, 'load-balancer-targets');
  log('Attached the instance as a target');

  await openTab(
    page,
    'Inbound traffic',
    page.getByRole('button', { name: 'Create certificate' }).first(),
  );
  await page.getByRole('button', { name: 'Create certificate' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create SSL/TLS certificate' });
  await dialog.getByRole('textbox', { name: 'Primary domain' }).fill('www.example.com');
  await dialog.getByRole('textbox', { name: /^Alternative domain names/ }).fill('example.com');
  await dialog.getByRole('textbox', { name: 'Certificate name' }).fill(certificateName);
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Created the certificate ${certificateName}.`);
  const attachCertificate = page.getByRole('button', { name: `Attach ${certificateName}` });
  await page.getByRole('table', { name: 'SSL/TLS certificates' }).getByText('Issued').waitFor();
  await attachCertificate.click();
  await expectFlash(page, `Attached ${certificateName}.`);
  await page.getByText('HTTP and HTTPS').first().waitFor();
  await page.getByRole('table', { name: 'Domain validation records' }).waitFor();
  await screenshot(page, 'load-balancer-https');
  log('Created a TLS certificate and attached it');

  await openTab(page, 'Health checks', page.getByRole('textbox', { name: 'Health check path' }));
  await page.getByRole('textbox', { name: 'Health check path' }).fill('/ping');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Changed the health check path to /ping.');
  await openTab(page, 'Session persistence', page.getByText('Enable session persistence'));
  await openTab(page, 'Tags', page.getByRole('button', { name: 'Save changes' }));
  await page.locator('input[value="smoke"]').waitFor();
  log('Changed the health check path; Session persistence and Tags render');

  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete load balancer' }));
  await page.getByRole('button', { name: 'Delete load balancer' }).click();
  await confirmInDialog(page, `Delete load balancer ${loadBalancerName}?`, 'Delete');
  await expectFlash(page, `Deleted the load balancer ${loadBalancerName}.`);
  await page.getByRole('searchbox', { name: FILTER_LABEL }).waitFor();
  log('Deleted the load balancer');
}

async function distributionFlow(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/networking/distributions/create`,
    page.getByRole('heading', { level: 1, name: 'Create a distribution' }),
  );
  await chooseOption(page, /^Origin Origin/, new RegExp(`^${instanceName}`));
  await page.getByRole('radio', { name: /^Cache everything/ }).waitFor();
  await page.getByRole('radio', { name: /^\$5 USD per month/ }).check();
  await page.getByRole('checkbox', { name: /^Enable WAF/ }).check();
  await page.getByRole('checkbox', { name: /^Add a web address/ }).check();
  await page.getByRole('textbox', { name: 'Web address name' }).fill(webAddressName);
  await page.getByRole('textbox', { name: 'Distribution name' }).fill(distributionName);
  await screenshot(page, 'create-distribution');
  await page.getByRole('button', { name: 'Create distribution' }).click();
  await expectFlash(page, `Created the distribution ${distributionName}.`);
  await page.getByRole('heading', { level: 1, name: distributionName }).waitFor();
  await page.getByText('Deployed', { exact: true }).first().waitFor();
  await page.getByText('No content delivery in the emulator').waitFor();
  await screenshot(page, 'distribution-general');
  log('Created a distribution with the instance as origin, a web address and WAF');

  await openTab(page, 'Caching', page.getByRole('button', { name: 'Reset cache' }));
  await page.getByRole('button', { name: 'Reset cache' }).click();
  await expectFlash(page, `Resetting the cache of ${distributionName}.`);
  await page.getByText('Completed', { exact: true }).waitFor();
  await screenshot(page, 'distribution-caching');
  log('Reset the cache');

  await openTab(page, 'Networking', page.getByRole('heading', { name: 'IPv6 networking' }));
  await page.getByRole('checkbox', { name: 'IPv6 networking' }).click();
  await expectFlash(page, `Turned off IPv6 networking for ${distributionName}.`);
  await openTab(page, 'Security', page.getByRole('table', { name: 'WAF rule groups' }));
  await page.getByRole('checkbox', { name: 'Core rule set' }).click();
  await expectFlash(page, `Turned on Core rule set for ${distributionName}.`);
  await screenshot(page, 'distribution-security');
  log('Turned off IPv6 networking and turned on a WAF rule group');

  await bucketOriginFlow(page);
  await smallerPlanFlow(page);

  await openTab(page, 'General', page.getByRole('button', { name: 'Disable distribution' }));
  await page.getByRole('button', { name: 'Disable distribution' }).click();
  await expectFlash(page, `Disabling the distribution ${distributionName}.`);
  const enable = page.getByRole('button', { name: 'Enable distribution' });
  // The button stays disabled while the change deploys; click waits until it is enabled
  await page.getByText('Deployed', { exact: true }).first().waitFor();
  await enable.click();
  await expectFlash(page, `Enabling the distribution ${distributionName}.`);
  await page.getByRole('button', { name: 'Disable distribution' }).waitFor();
  log('Disabled and enabled the distribution');

  await openTab(page, 'Domains', page.getByRole('heading', { name: 'Custom domains' }));
  await page.getByRole('button', { name: 'Detach web address' }).click();
  await confirmInDialog(page, 'Detach web address', 'Detach');
  await expectFlash(page, 'Detaching ');
  await page.getByRole('button', { name: 'Attach web address' }).waitFor();
  await screenshot(page, 'distribution-domains');
  log('Detached the web address');

  await openTab(page, 'Delete', page.getByRole('button', { name: 'Delete distribution' }));
  await page.getByRole('button', { name: 'Delete distribution' }).click();
  await confirmInDialog(page, `Delete distribution ${distributionName}?`, 'Delete');
  await expectFlash(page, `Deleted the distribution ${distributionName}.`);
  await page.getByRole('searchbox', { name: FILTER_LABEL }).waitFor();
  log('Deleted the distribution');
}

async function bucketOriginFlow(page) {
  await openTab(page, 'Origin', page.getByRole('heading', { name: 'Current origin' }));
  await page.getByRole('radio', { name: 'Bucket' }).check();
  await chooseOption(page, /^Origin Origin/, new RegExp(`^${bucketName}`));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `now uses ${bucketName} as its origin.`);
  await page.getByRole('checkbox', { name: /^Enable private origin access/ }).click();
  await expectFlash(page, `Turned on private origin access for ${distributionName}.`);
  await page.getByRole('button', { name: 'Add custom error response' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add custom error response' });
  await dialog.getByRole('radio', { name: /^Custom error response/ }).check();
  await chooseOption(page, /^HTTP error code/, '404');
  await dialog.getByRole('textbox', { name: 'Response path' }).fill('/404.html');
  await chooseOption(page, /^HTTP response code/, '404');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expectFlash(page, 'Saved the error response for 404.');
  await page
    .getByRole('table', { name: 'Custom error responses' })
    .getByText('/404.html')
    .waitFor();
  await screenshot(page, 'distribution-hosting');
  log('Moved the distribution to a bucket and added an error page');

  await page.getByRole('radio', { name: 'Instance' }).check();
  await chooseOption(page, /^Origin Origin/, new RegExp(`^${instanceName}`));
  await page.getByText('Private origin access is turned off with this change').waitFor();
  await screenshot(page, 'distribution-private-access');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `now uses ${instanceName} as its origin.`);
  log('Moved the distribution back to the instance, which turned off private origin access');
}

async function smallerPlanFlow(page) {
  const changePlan = page.getByRole('button', { name: 'Change plan' });
  await openTab(page, 'Change plan', changePlan);
  await page.getByRole('radio', { name: /^\$2\.50 USD per month/ }).check();
  await page.getByText('WAF is turned off with this plan').waitFor();
  await screenshot(page, 'distribution-smaller-plan');
  await changePlan.click();
  await expectFlash(page, `Changed the plan of ${distributionName}.`);
  await openTab(page, 'Security', page.getByRole('button', { name: 'Enable WAF' }));
  log('Changed to the smallest plan, which turned off WAF');
}

async function webAddressFlow(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/web-addresses`,
    page.getByRole('heading', { level: 1, name: 'Lightsail web addresses' }),
  );
  await page.getByRole('button', { name: new RegExp(`^Actions for ${webAddressName}\\.`) }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('confirm');
  await confirmInDialog(page, 'Delete web address', 'Delete web address');
  await expectFlash(page, `Deleted the web address ${webAddressName}.`);
  log('Deleted the web address');
}

async function deleteWebAddress() {
  const address = `/lightsail/web-addresses/${encodeURIComponent(webAddressName)}`;
  await api('POST', `${address}/detach`, {}).catch(() => {});
  await api('DELETE', address);
}

async function cleanUp() {
  const steps = [
    deleteWebAddress,
    () => api('DELETE', `/lightsail/distributions/${encodeURIComponent(distributionName)}`),
    () => api('DELETE', `/lightsail/buckets/${encodeURIComponent(bucketName)}?force=true`),
    () => api('DELETE', `/lightsail/load-balancers/${encodeURIComponent(loadBalancerName)}`),
    () => api('POST', `/lightsail/static-ips/${encodeURIComponent(staticIpName)}/detach`),
    () => api('DELETE', `/lightsail/static-ips/${encodeURIComponent(staticIpName)}`),
    () => api('DELETE', `/lightsail/instances/${encodeURIComponent(instanceName)}`),
  ];
  // A delete is refused while the one before it still runs, so what is left is tried again
  let remaining = steps;
  for (let attempt = 0; attempt < CLEAN_UP_ATTEMPTS && remaining.length > 0; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    const failed = [];
    for (const step of remaining) {
      try {
        await step();
      } catch {
        failed.push(step);
      }
    }
    remaining = failed;
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let page;
  try {
    await createTestInstance();
    await api('POST', '/lightsail/buckets', { bucketName, bundleId: 'small_1_0' });
    page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await checkNetworkingPage(page);
    await staticIpFlow(page);
    await loadBalancerFlow(page);
    await distributionFlow(page);
    await webAddressFlow(page);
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
      `[lightsail-networking smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
