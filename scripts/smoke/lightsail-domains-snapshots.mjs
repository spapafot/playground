// Browser smoke test for the Lightsail Domains & DNS, certificates, snapshots, exports, alarm
// notifications, instance Metrics tab and Getting started pages. Needs the API, the web dev
// server and the emulator. It creates a DNS zone in the form, adds an A and a TXT record, edits
// the A record and deletes the TXT record and the zone; creates a certificate, waits for it to be
// issued and deletes it; takes an instance snapshot through the API and opens "Create new
// instance" from the Snapshots page; opens Exports; on the instance's Metrics tab adds an email
// contact and an alarm, tests the alarm to In alarm, finds both on Alarm notifications and
// deletes them; and opens Getting started. It exports nothing (export records cannot be
// deleted). Whatever it makes is deleted again through the API, also when a step fails.
// Usage: node scripts/smoke/lightsail-domains-snapshots.mjs [screenshot directory]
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
const POLL_INTERVAL_MS = 300;
const STATE_TIMEOUT_MS = 15_000;
const VIEWPORT = { width: 1440, height: 1000 };
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const CONTACT_EMAIL = 'lc-ls@example.com';

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'lightsail-domains-snapshots');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const zoneName = `lc-ls-dns-${suffix}.dev`;
const certificateName = `lc-ls-dns-cert-${suffix}`;
const instanceName = `lc-ls-mon-web-${suffix}`;
const snapshotName = `lc-ls-snap-${suffix}`;
const alarmName = `${instanceName}-CPUUtilization-1`;
const instancePath = `/lightsail/instances/${encodeURIComponent(instanceName)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function log(message) {
  console.log(`[lightsail-domains-snapshots smoke] ${message}`);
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

async function waitForState(apiPath, key, state) {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const body = await api('GET', apiPath);
    if (body?.[key]?.state === state) return;
    if (Date.now() > deadline) throw new Error(`${apiPath} did not reach ${state}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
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
    if (!url.includes('/api/') || response.status() < 400) return;
    recordProblem(`API ${response.request().method()} ${url} -> ${response.status()}`);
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
      '/lightsail/domains',
      '/lightsail/domains/create',
      '/lightsail/domains/lc-ls-dns-warm-up.dev',
      '/lightsail/certificates',
      '/lightsail/certificates/create',
      '/lightsail/snapshots',
      '/lightsail/exports',
      '/lightsail/notifications',
      '/lightsail/getting-started',
      '/lightsail/instances/lc-ls-mon-warm-up?tab=metrics',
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

async function createZoneInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/domains/create`,
    page.getByRole('heading', { level: 1, name: 'Create a DNS zone' }),
  );
  await page.getByRole('textbox', { name: 'Domain name' }).fill(zoneName);
  await screenshot(page, 'create-dns-zone');
  await page.getByRole('button', { name: 'Create DNS zone' }).click();
  await expectFlash(page, `Created the DNS zone ${zoneName}.`);
  await page.getByRole('heading', { level: 1, name: zoneName }).waitFor();
  await page.getByText('No records', { exact: true }).waitFor();
  log('Created the DNS zone in the form');
}

async function addRecord(page, { type, subdomain, valueLabel, value }) {
  await page.getByRole('button', { name: 'Add record' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Add record' });
  if (type !== 'A') {
    await dialog.getByRole('button', { name: /Record type/ }).click();
    await page.getByRole('option', { name: new RegExp(`^${type} record`) }).click();
  }
  await dialog.getByRole('textbox', { name: 'Record name' }).fill(subdomain);
  await dialog.getByRole('textbox', { name: valueLabel }).fill(value);
  await dialog.getByRole('button', { name: 'Add record' }).click();
  const name = subdomain ? `${subdomain}.${zoneName}` : zoneName;
  await expectFlash(page, `Added the ${type} record ${name}.`);
  await dialog.waitFor({ state: 'hidden' });
}

async function editRecords(page) {
  await addRecord(page, {
    type: 'A',
    subdomain: 'www',
    valueLabel: /^(Resolves to|IP address)$/,
    value: '192.0.2.10',
  });
  await addRecord(page, {
    type: 'TXT',
    subdomain: '',
    valueLabel: 'Value',
    value: '"v=spf1 -all"',
  });
  const records = page.getByRole('table', { name: 'DNS records' });
  await records.getByText('"v=spf1 -all"').waitFor();
  await screenshot(page, 'dns-records');

  await page.getByRole('button', { name: `Edit A record www.${zoneName}` }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit record' });
  await editDialog.getByRole('textbox', { name: /^(Resolves to|IP address)$/ }).fill('192.0.2.20');
  await editDialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Saved the A record www.${zoneName}.`);
  await records.getByText('192.0.2.20').waitFor();

  await page.getByRole('button', { name: `Delete TXT record ${zoneName}` }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete record?' });
  await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the TXT record ${zoneName}.`);
  await records.getByText('"v=spf1 -all"').waitFor({ state: 'detached' });
  log('Added an A and a TXT record, edited the A record and deleted the TXT record');
}

async function deleteZone(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/domains/${zoneName}`,
    page.getByRole('heading', { level: 1, name: zoneName }),
  );
  await page.getByRole('tab', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete DNS zone' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete DNS zone ${zoneName}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the DNS zone ${zoneName}.`);
  await page.getByRole('link', { name: zoneName }).waitFor({ state: 'detached' });
  await screenshot(page, 'domains-after-delete');
  log('Deleted the DNS zone');
}

async function createAndDeleteCertificate(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/certificates/create`,
    page.getByRole('heading', { level: 1, name: 'Create a certificate' }),
  );
  await page.getByRole('textbox', { name: 'Domain name' }).fill(`www.${zoneName}`);
  await page.getByRole('button', { name: 'Add domain name' }).click();
  await page.getByRole('textbox', { name: 'Alternative domain name 1' }).fill(zoneName);
  await page.getByRole('textbox', { name: 'Certificate name' }).fill(certificateName);
  await screenshot(page, 'create-certificate');
  await page.getByRole('button', { name: 'Create certificate' }).click();
  await expectFlash(page, `Created the certificate ${certificateName}.`);
  const table = page.getByRole('table', { name: 'Certificates' });
  const row = table.getByRole('row').filter({ hasText: certificateName });
  await row.getByText('Issued', { exact: true }).waitFor();
  await screenshot(page, 'certificates');

  await row.getByRole('button', { name: `Actions for ${certificateName}` }).click();
  await page.getByRole('menuitem', { name: 'View validation records' }).click();
  const records = page.getByRole('dialog', { name: `Validation records of ${certificateName}` });
  await records.getByText(zoneName, { exact: true }).waitFor();
  await screenshot(page, 'certificate-validation-records');
  await records.getByRole('button', { name: 'Close' }).click();

  await row.getByRole('button', { name: `Actions for ${certificateName}` }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${certificateName}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the certificate ${certificateName}.`);
  await table.getByText(certificateName).waitFor({ state: 'detached' });
  log('Created a certificate, saw it issued with its validation records and deleted it');
}

async function createInstanceAndSnapshot() {
  await api('POST', '/lightsail/instances', {
    instanceNames: [instanceName],
    availabilityZone: 'us-east-1a',
    blueprintId: 'ubuntu_24_04',
    bundleId: 'nano_3_0',
  });
  await waitForState(
    `/lightsail/instances/${encodeURIComponent(instanceName)}`,
    'instance',
    'running',
  );
  await api('POST', `/lightsail/instances/${encodeURIComponent(instanceName)}/snapshots`, {
    snapshotName,
  });
  await waitForState(
    `/lightsail/instance-snapshots/${encodeURIComponent(snapshotName)}`,
    'instanceSnapshot',
    'available',
  );
  log('Created a test instance and an instance snapshot through the API');
}

async function createInstanceFromSnapshot(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/snapshots`,
    page.getByRole('heading', { name: /Instance snapshots/ }),
  );
  const group = page.getByRole('region', { name: `Snapshots of ${instanceName}` });
  await group.getByText(snapshotName).waitFor();
  await screenshot(page, 'snapshots');
  await group.getByRole('button', { name: `Actions for ${snapshotName}` }).click();
  await page.getByRole('menuitem', { name: 'Create new instance' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create an instance' }).waitFor();
  if (!page.url().includes(`snapshot=${encodeURIComponent(snapshotName)}`)) {
    throw new Error(`Create new instance opened ${page.url()} without the snapshot`);
  }
  await page.getByText(snapshotName).first().waitFor();
  await screenshot(page, 'create-instance-from-snapshot');
  log('Opened the create form prefilled from the instance snapshot');
}

async function openExports(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/exports`,
    page.getByRole('heading', { level: 1, name: 'Exports' }),
  );
  await page.getByRole('heading', { name: 'Current tasks' }).waitFor();
  await page.getByText('There are no tasks currently in progress.').waitFor();
  await page.getByRole('table', { name: 'Completed exports' }).waitFor();
  await screenshot(page, 'exports');
  log('Opened Exports');
}

async function addAlarmWithContact(page) {
  await openPage(
    page,
    `${BASE_URL}${instancePath}?tab=metrics`,
    page.getByRole('heading', { name: 'Metrics' }),
  );
  await page.getByText(/The emulator answers one data point with the value 0/).waitFor();
  await page.getByText('Times are in UTC.').waitFor();
  await page.getByRole('button', { name: 'Add alarm' }).click();
  const alarmDialog = page.getByRole('dialog', { name: 'Add alarm' });
  await alarmDialog.getByRole('spinbutton', { name: 'Threshold (percent)' }).fill('80');
  await alarmDialog.getByRole('button', { name: 'Add email contact' }).click();
  const contactDialog = page.getByRole('dialog', { name: 'Add email contact' });
  await contactDialog.getByRole('textbox', { name: 'Email address' }).fill(CONTACT_EMAIL);
  await contactDialog.getByRole('button', { name: 'Add contact' }).click();
  await expectFlash(page, `Added the email contact ${CONTACT_EMAIL}.`);
  await alarmDialog.waitFor();
  const emailCheckbox = alarmDialog.getByRole('checkbox', { name: /^Email/ });
  await emailCheckbox.check();
  await screenshot(page, 'add-alarm');
  await alarmDialog.getByRole('button', { name: 'Create alarm' }).click();
  await expectFlash(page, `Created the alarm ${alarmName}.`);
  const alarms = page.getByRole('table', { name: 'Alarms' });
  await alarms.getByText('Insufficient data').waitFor();

  await alarms.getByRole('button', { name: `Actions for ${alarmName}` }).click();
  await page.getByRole('menuitem', { name: 'Test alarm: In alarm' }).click();
  await expectFlash(page, `Set the alarm ${alarmName} to In alarm.`);
  await alarms.getByText('In alarm', { exact: true }).waitFor();
  await screenshot(page, 'instance-metrics');
  log('Added an email contact and an alarm on the Metrics tab and tested it to In alarm');
}

async function checkNotifications(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/notifications`,
    page.getByRole('heading', { level: 1, name: 'Alarm notifications' }),
  );
  await page
    .getByRole('table', { name: 'Alarms in the In alarm state' })
    .getByText(alarmName)
    .waitFor();
  await page
    .getByRole('table', { name: 'Contacts pending verification' })
    .getByText(CONTACT_EMAIL)
    .waitFor();
  await screenshot(page, 'alarm-notifications');
  log('Alarm notifications lists the alarm in alarm and the contact pending verification');
}

async function deleteAlarmAndContact(page) {
  await openPage(
    page,
    `${BASE_URL}${instancePath}?tab=metrics`,
    page.getByRole('table', { name: 'Alarms' }).getByText(alarmName),
  );
  const alarms = page.getByRole('table', { name: 'Alarms' });
  await alarms.getByRole('button', { name: `Actions for ${alarmName}` }).click();
  await page.getByRole('menuitem', { name: 'Delete alarm' }).click();
  const alarmDialog = page.getByRole('dialog', { name: `Delete ${alarmName}?` });
  await alarmDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the alarm ${alarmName}.`);
  await alarms.getByText(alarmName).waitFor({ state: 'detached' });

  const contacts = page.getByRole('table', { name: 'Notification contacts' });
  await contacts
    .getByRole('row')
    .filter({ hasText: CONTACT_EMAIL })
    .getByRole('button', { name: 'Delete' })
    .click();
  const contactDialog = page.getByRole('dialog', { name: `Delete ${CONTACT_EMAIL}?` });
  await contactDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Deleted the contact ${CONTACT_EMAIL}.`);
  await contacts.getByText(CONTACT_EMAIL).waitFor({ state: 'detached' });
  log('Deleted the alarm and the contact on the Metrics tab');
}

async function openGettingStarted(page) {
  await openPage(
    page,
    `${BASE_URL}/lightsail/getting-started`,
    page.getByRole('heading', { level: 1, name: 'Welcome to Amazon Lightsail' }),
  );
  await page.getByRole('heading', { name: 'Begin your Lightsail journey' }).waitFor();
  await page.getByRole('link', { name: 'Create an instance' }).waitFor();
  await screenshot(page, 'getting-started');
  log('Opened Getting started');
}

async function cleanUp() {
  const steps = [
    () => api('DELETE', `/lightsail/domains/${encodeURIComponent(zoneName)}`),
    () => api('DELETE', `/lightsail/certificates/${encodeURIComponent(certificateName)}`),
    () => api('DELETE', `/lightsail/alarms/${encodeURIComponent(alarmName)}`),
    async () => {
      const body = await api('GET', '/lightsail/contact-methods');
      const email = body?.contactMethods.find((contact) => contact.protocol === 'Email');
      if (email?.contactEndpoint === CONTACT_EMAIL) {
        await api('DELETE', '/lightsail/contact-methods/Email');
      }
    },
    () => api('DELETE', `/lightsail/instance-snapshots/${encodeURIComponent(snapshotName)}`),
    () => api('DELETE', `/lightsail/instances/${encodeURIComponent(instanceName)}`),
  ];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      log(`Clean-up step failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let page;
  try {
    page = await browser.newPage({ viewport: VIEWPORT });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createZoneInForm(page);
    await editRecords(page);
    // The emulator issues a certificate only for domains that a DNS zone covers
    await createAndDeleteCertificate(page);
    await deleteZone(page);
    await createInstanceAndSnapshot();
    await createInstanceFromSnapshot(page);
    await openExports(page);
    await addAlarmWithContact(page);
    await checkNotifications(page);
    await deleteAlarmAndContact(page);
    await openGettingStarted(page);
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
      `[lightsail-domains-snapshots smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
