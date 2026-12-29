// Browser smoke test for the EC2 Instances and Instance types screens. Needs the API, the web
// dev server and the emulator running. It launches one instance with the SDK (the launch page
// belongs to another area), drives it through the list, the details (Monitoring included) and
// the actions (Create image included), and terminates it. The image it creates is deregistered
// with its snapshot at the end. Usage: node scripts/smoke/ec2-instances.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  DeleteVolumeCommand,
  DeregisterImageCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  ModifyInstanceAttributeCommand,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const RESIZED_INSTANCE_TYPE = 't3.small';
const AVAILABILITY_ZONE = 'us-east-1a';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const IMAGE_ID_PATTERN = /ami-[0-9a-f]+/;
// The emulator publishes the AWS/EC2 metrics about 2 s after launch; the tab reads them once
const METRICS_ATTEMPTS = 5;
const METRICS_WAIT_MS = 3000;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
// The run provokes these on purpose: terminating a protected instance
const EXPECTED_API_ERRORS = [
  { method: 'POST', pattern: /\/api\/ec2\/instances\/terminate$/, status: 400 },
];

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-instances');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const instanceName = `lc-ec2-inst-smoke-${suffix}`;
const renamedName = `lc-ec2-inst-smoke-renamed-${suffix}`;
const imageName = `lc-ec2-inst-smoke-image-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let instanceId = '';
let rootVolumeId = '';
let imageId = '';

function log(message) {
  console.log(`[ec2-instances smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function readCredentials() {
  const text = readFileSync(path.join(emulatorDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) =>
    text
      .split(/\r?\n/)
      .find((line) => line.trim().startsWith(key))
      ?.split('=')[1]
      ?.trim();
  return {
    accessKeyId: value('aws_access_key_id'),
    secretAccessKey: value('aws_secret_access_key'),
  };
}

function createEc2Client() {
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) });
  return new EC2Client({
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  });
}

const ec2 = createEc2Client();

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function launchInstance() {
  const images = await ec2.send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  const imageId = images.Images?.[0]?.ImageId;
  if (!imageId) throw new Error('The emulator has no Amazon Linux 2023 x86_64 AMI.');
  const run = await ec2.send(
    new RunInstancesCommand({
      ImageId: imageId,
      InstanceType: INSTANCE_TYPE,
      MinCount: 1,
      MaxCount: 1,
      Placement: { AvailabilityZone: AVAILABILITY_ZONE },
      UserData: Buffer.from('#!/bin/bash\necho smoke\n').toString('base64'),
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: instanceName }] },
      ],
    }),
  );
  instanceId = run.Instances?.[0]?.InstanceId ?? '';
  await sleep(SETTLE_MS);
  const described = await ec2.send(
    new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: [instanceId] }] }),
  );
  rootVolumeId =
    described.Reservations?.[0]?.Instances?.[0]?.BlockDeviceMappings?.[0]?.Ebs?.VolumeId ?? '';
  log(`Launched ${instanceId} (${instanceName}) with root volume ${rootVolumeId}`);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function isExpectedApiError(method, url, status) {
  return EXPECTED_API_ERRORS.some(
    (expected) =>
      expected.method === method && expected.pattern.test(url) && expected.status === status,
  );
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const request = response.request();
    const url = response.url();
    if (!url.includes('/api/') || response.status() < 400) return;
    if (isExpectedApiError(request.method(), url, response.status())) return;
    recordProblem(`API ${request.method()} ${url} -> ${response.status()}`);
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
      '/ec2/instances',
      `/ec2/instances/${instanceId}`,
      `/ec2/instances/${instanceId}/create-image`,
      '/ec2/instance-types',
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

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

/** The dropdown buttons, not the sortable column headers of the same name. */
function menuButton(page, name) {
  return page
    .locator('button[aria-haspopup]')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .first();
}

async function chooseState(page, item) {
  await menuButton(page, 'Instance state').click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function chooseAction(page, item) {
  await menuButton(page, 'Actions').click();
  await page.getByRole('combobox', { name: 'Filter actions' }).fill(item);
  await page.getByRole('menuitem', { name: new RegExp(`^${item}`) }).click();
}

async function waitForState(page, stateLabel) {
  await page
    .getByRole('heading', { level: 1, name: /Instance summary/ })
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await page
    .locator('[class*="awsui_key-value-pairs"]')
    .first()
    .getByText(stateLabel, { exact: true })
    .waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function showList(page) {
  log('Instances list');
  await openPage(
    page,
    `${BASE_URL}/ec2/instances`,
    page.getByRole('heading', { level: 1, name: /Instances/ }),
  );
  await expectTitle(page, 'Instances | EC2');
  const row = page.getByRole('row').filter({ hasText: instanceId });
  await row.getByText('2/2 checks passed').waitFor({ timeout: STEP_TIMEOUT_MS });
  await screenshot(page, 'instances-list');

  log('Split panel');
  await page.getByRole('checkbox', { name: `Select ${instanceId}` }).check();
  await page.getByText(`${instanceId} (${instanceName})`).first().waitFor();
  await page.getByText('Instance summary').first().waitFor();
  await screenshot(page, 'instances-split-panel');

  log('Last group of the Actions menu, above the split panel');
  await menuButton(page, 'Actions').click();
  await page.getByRole('menuitem', { name: 'Monitor and troubleshoot' }).click();
  await page.getByRole('menuitem', { name: 'Get system log' }).click();
  await page
    .getByRole('dialog', { name: 'Get system log' })
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click();

  log('Rename in place');
  await page.getByRole('button', { name: `Edit ${instanceId} Name` }).click();
  await page.getByRole('textbox', { name: `Name of ${instanceId}` }).fill(renamedName);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await row.getByText(renamedName).waitFor();
}

async function useFilterSets(page) {
  log('Save, use and delete a filter set');
  const chooseAction = async (name) => {
    await page.getByRole('button', { name: 'Filter set actions' }).click();
    await page.getByRole('menuitem', { name }).click();
  };
  const row = page.getByRole('row').filter({ hasText: instanceId });
  await openPage(
    page,
    `${BASE_URL}/ec2/instances?state=stopped`,
    page.getByText('0 matches').first(),
  );
  await chooseAction('Save as new filter set');
  const dialog = page.getByRole('dialog', { name: 'Save filter set' });
  await dialog.getByRole('textbox', { name: 'Filter set name' }).fill('Stopped instances');
  await screenshot(page, 'save-filter-set');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Successfully saved filter set Stopped instances');

  await openPage(page, `${BASE_URL}/ec2/instances`, row);
  await page.getByRole('button', { name: /Saved filter sets/ }).click();
  await page.getByRole('option', { name: 'Stopped instances' }).click();
  await page.getByRole('button', { name: 'Remove token Instance state = stopped' }).waitFor();
  await screenshot(page, 'saved-filter-set');
  await chooseAction('Delete current filter set');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Successfully deleted filter set Stopped instances');
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await row.waitFor();
}

async function showDetails(page) {
  log('Instance details');
  await openPage(
    page,
    `${BASE_URL}/ec2/instances/${instanceId}`,
    page.getByRole('heading', {
      level: 1,
      name: `Instance summary for ${instanceId} (${renamedName})`,
    }),
  );
  await expectTitle(page, 'Instance details | EC2');
  await screenshot(page, 'instance-details');
  for (const [tab, readyText] of [
    ['Status and alarms', 'Instance reachability check passed'],
    ['Security', 'Security group rule ID'],
    ['Networking', 'Elastic network interface'],
    ['Storage', rootVolumeId || 'Block devices'],
    ['Tags', renamedName],
  ]) {
    await page.getByRole('tab', { name: tab }).click();
    await page.getByText(readyText).first().waitFor();
    await screenshot(page, `instance-tab-${tab.toLowerCase().replaceAll(' ', '-')}`);
  }
  await showMonitoring(page);
}

async function showMonitoring(page) {
  log('Monitoring tab');
  await page.getByRole('tab', { name: 'Monitoring' }).click();
  const cpu = page.getByRole('region', { name: 'CPU utilization (%)' });
  await cpu.waitFor();
  // The legend names the series once a datapoint is there; refresh until the emulator has one
  for (let attempt = 1; ; attempt += 1) {
    try {
      await cpu.getByText('CPUUtilization').first().waitFor({ timeout: METRICS_WAIT_MS });
      break;
    } catch {
      if (attempt >= METRICS_ATTEMPTS) throw new Error('The CPU utilization graph has no data');
      await page.getByRole('button', { name: 'Refresh metrics' }).click();
    }
  }
  await page.getByRole('region', { name: 'Status check failed (any) (count)' }).waitFor();
  await screenshot(page, 'instance-tab-monitoring');
}

async function createImage(page) {
  log('Create image');
  await chooseAction(page, 'Create image');
  await page.getByRole('heading', { level: 1, name: 'Create image' }).waitFor();
  await expectTitle(page, 'Create image | EC2');
  if (rootVolumeId) await page.getByText(rootVolumeId).waitFor();
  await page.getByRole('textbox', { name: 'Image name' }).fill(imageName);
  await page.getByRole('checkbox', { name: /Reboot instance/ }).uncheck();
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('Name');
  await page.getByPlaceholder('Enter value').fill(imageName);
  await screenshot(page, 'create-image');
  await page.getByRole('button', { name: 'Create image', exact: true }).click();
  const flash = page.getByText(/Currently creating AMI ami-/).first();
  await flash.waitFor();
  imageId = ((await flash.textContent()) ?? '').match(IMAGE_ID_PATTERN)?.[0] ?? '';
  if (!imageId) throw new Error('Create image did not name the new AMI');
  log(`Created ${imageId}`);
  await page
    .getByRole('heading', { level: 1, name: new RegExp(`Instance summary for ${instanceId}`) })
    .waitFor();
  const image = await (await fetch(`${API_URL}/ec2/images/${imageId}`)).json();
  if (image.image?.name !== imageName) throw new Error(`Unexpected AMI ${JSON.stringify(image)}`);
}

async function troubleshoot(page) {
  log('Get system log');
  await chooseAction(page, 'Get system log');
  let dialog = page.getByRole('dialog', { name: 'Get system log' });
  await dialog.getByText('Linux version').first().waitFor();
  await screenshot(page, 'system-log');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  log('Get instance screenshot');
  await chooseAction(page, 'Get instance screenshot');
  dialog = page.getByRole('dialog', { name: 'Get instance screenshot' });
  await dialog.getByRole('img', { name: `Screenshot of ${instanceId}` }).waitFor();
  await screenshot(page, 'instance-screenshot');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
}

async function stopResizeStart(page) {
  log('Stop');
  await chooseState(page, 'Stop instance');
  await page
    .getByRole('dialog', { name: 'Stop instance?' })
    .getByRole('button', { name: 'Stop' })
    .click();
  await expectFlash(page, `Successfully initiated stopping of ${instanceId}`);
  await waitForState(page, 'Stopped');

  log('Change instance type');
  await chooseAction(page, 'Change instance type');
  const dialog = page.getByRole('dialog', { name: 'Change instance type' });
  await dialog.getByRole('button', { name: /New instance type/ }).click();
  await page.keyboard.type(RESIZED_INSTANCE_TYPE);
  await dialog
    .getByRole('option', { name: new RegExp(`^${RESIZED_INSTANCE_TYPE.replace('.', '\\.')}`) })
    .first()
    .click();
  await screenshot(page, 'change-instance-type');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expectFlash(page, `to ${RESIZED_INSTANCE_TYPE}`);

  log('Change CPU options');
  await chooseAction(page, 'Change CPU options');
  const cpuDialog = page.getByRole('dialog', { name: 'Change CPU options' });
  await cpuDialog.getByRole('radio', { name: 'Specify CPU options' }).check();
  await cpuDialog.getByRole('button', { name: /Threads per core/ }).click();
  await page.getByRole('option', { name: '1', exact: true }).click();
  await screenshot(page, 'change-cpu-options');
  await cpuDialog.getByRole('button', { name: 'Change', exact: true }).click();
  await expectFlash(page, `Successfully updated CPU options for ${instanceId}`);

  log('Start');
  await chooseState(page, 'Start instance');
  await page
    .getByRole('dialog', { name: 'Start instance?' })
    .getByRole('button', { name: 'Start' })
    .click();
  await waitForState(page, 'Running');
}

async function protectAndTerminate(page) {
  log('Termination protection');
  await chooseAction(page, 'Change termination protection');
  let dialog = page.getByRole('dialog', { name: 'Change termination protection' });
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Successfully updated termination protection for ${instanceId}`);

  log('Terminate refused while protected');
  await chooseState(page, 'Terminate (delete) instance');
  dialog = page.getByRole('dialog', { name: 'Terminate (delete) instance?' });
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Terminate (delete)' }).click();
  await expectFlash(page, 'Failed to terminate instances');
  await screenshot(page, 'terminate-refused');

  await chooseAction(page, 'Change termination protection');
  dialog = page.getByRole('dialog', { name: 'Change termination protection' });
  await dialog.getByRole('checkbox').uncheck();
  await dialog.getByRole('button', { name: 'Save' }).click();

  log('Terminate');
  await chooseState(page, 'Terminate (delete) instance');
  dialog = page.getByRole('dialog', { name: 'Terminate (delete) instance?' });
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Terminate (delete)' }).click();
  await expectFlash(page, `Successfully terminated (deleted) ${instanceId}`);
  await waitForState(page, 'Terminated');
  await screenshot(page, 'terminated');
}

async function showInstanceTypes(page) {
  log('Instance types');
  await openPage(
    page,
    `${BASE_URL}/ec2/instance-types`,
    page.getByRole('heading', { level: 1, name: /Instance types/ }),
  );
  await expectTitle(page, 'Instance types | EC2');
  await page.getByRole('checkbox', { name: 'Select a1.large' }).waitFor();
  await screenshot(page, 'instance-types');
  const filter = page.getByRole('combobox', { name: 'Filter instance types by attribute' });
  await filter.fill(INSTANCE_TYPE);
  await filter.press('Enter');
  await page
    .getByRole('table', { name: 'Instance types' })
    .getByRole('button', { name: INSTANCE_TYPE, exact: true })
    .click();
  await page.getByText('On-Demand Ubuntu Pro pricing').first().waitFor();
  await screenshot(page, 'instance-type-split-panel');

  log('Instance type finder');
  await page.getByRole('button', { name: 'Instance type finder' }).click();
  const finder = page.getByRole('dialog', { name: 'Get advice on instance type selection' });
  await finder.getByRole('button', { name: /^CPU manufacturer/ }).click();
  await page.getByRole('option', { name: 'Intel', exact: true }).click();
  for (const [parameter, minimum, maximum] of [
    ['Number of vCPUs', '2', '2'],
    ['Memory (GiB)', '', '8'],
    ['Network performance (Gb/s)', '', '20'],
  ]) {
    await finder.getByRole('button', { name: /^Add parameters/ }).click();
    await page.getByRole('option', { name: parameter, exact: true }).click();
    await finder.getByRole('button', { name: 'Add', exact: true }).click();
    await finder.getByRole('spinbutton', { name: `${parameter} minimum` }).fill(minimum);
    await finder.getByRole('spinbutton', { name: `${parameter} maximum` }).fill(maximum);
  }
  await screenshot(page, 'instance-type-finder');
  await finder.getByRole('button', { name: 'Get instance type advice' }).click();
  await finder.getByRole('radio', { name: 'Select t3.nano' }).waitFor();
  await screenshot(page, 'instance-type-finder-results');
  await finder.getByRole('button', { name: 'Close', exact: true }).click();
  await finder.waitFor({ state: 'hidden' });

  log('Download the list, launch with the selected type');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Download list CSV' }).click();
  const csv = readFileSync(await (await download).path(), 'utf8');
  if (!csv.split('\r\n')[1]?.startsWith(`${INSTANCE_TYPE},`)) {
    throw new Error(`The CSV file does not start with the filtered type: ${csv.slice(0, 200)}`);
  }
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Launch instance' }).click();
  await page.waitForURL(new RegExp(`/ec2/instances/launch\\?instanceType=${INSTANCE_TYPE}`));
  await page
    .getByRole('button', { name: /^Instance type/ })
    .filter({ hasText: INSTANCE_TYPE })
    .waitFor();
}

async function cleanUp() {
  if (imageId) {
    await ec2
      .send(new DeregisterImageCommand({ ImageId: imageId, DeleteAssociatedSnapshots: true }))
      .then(() => log(`Deregistered ${imageId} and deleted its snapshot`))
      .catch((error) => log(`Could not deregister ${imageId}: ${error.message}`));
  }
  if (!instanceId) return;
  await ec2
    .send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        DisableApiTermination: { Value: false },
      }),
    )
    .catch(() => {});
  await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] })).catch(() => {});
  if (!rootVolumeId) return;
  const volumeState = async () =>
    (
      await ec2.send(
        new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [rootVolumeId] }] }),
      )
    ).Volumes?.[0]?.State;
  // The API's terminate deletes the root volume; this covers a run that failed earlier
  if ((await volumeState()) === 'in-use') {
    await sleep(SETTLE_MS);
    await ec2.send(new DetachVolumeCommand({ VolumeId: rootVolumeId })).catch(() => {});
    await sleep(SETTLE_MS);
  }
  if ((await volumeState()) === 'available') {
    await ec2.send(new DeleteVolumeCommand({ VolumeId: rootVolumeId }));
    log(`Deleted the leftover root volume ${rootVolumeId}`);
  }
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await launchInstance();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await showList(page);
    await useFilterSets(page);
    await showDetails(page);
    await troubleshoot(page);
    await createImage(page);
    await stopResizeStart(page);
    await protectAndTerminate(page);
    await showInstanceTypes(page);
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
  console.error(`[ec2-instances smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
