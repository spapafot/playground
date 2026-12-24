// Browser smoke test for the EC2 Dashboard, the instance actions that act on other areas
// (network interfaces, Elastic IPs, volumes) and the launch templates list and detail. Needs
// the API, the web dev server and the emulator running. It creates one instance, one network
// interface, one volume and one Elastic IP with the SDK and a two-version launch template
// through the API, drives the Dashboard, the Actions items and the launch template pages, and
// deletes everything it made.
// Usage: node scripts/smoke/ec2-dashboard.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  AllocateAddressCommand,
  AssociateAddressCommand,
  AttachVolumeCommand,
  CreateNetworkInterfaceCommand,
  CreateVolumeCommand,
  DeleteNetworkInterfaceCommand,
  DeleteVolumeCommand,
  DescribeAddressesCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DescribeSubnetsCommand,
  DescribeVolumesCommand,
  DetachNetworkInterfaceCommand,
  DetachVolumeCommand,
  DisassociateAddressCommand,
  EC2Client,
  ReleaseAddressCommand,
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
const AVAILABILITY_ZONE = 'us-east-1a';
const DATA_DEVICE = '/dev/sdf';
const DATA_VOLUME_GIB = 1;
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-dashboard');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const resourceName = `lc-ec2-dash-smoke-${suffix}`;
const nameTags = (resourceType) => [
  { ResourceType: resourceType, Tags: [{ Key: 'Name', Value: resourceName }] },
];

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
const created = {
  instanceId: '',
  networkInterfaceId: '',
  volumeId: '',
  allocationId: '',
  publicIp: '',
  launchTemplateId: '',
};

function log(message) {
  console.log(`[ec2-dashboard smoke] ${message}`);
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

async function apiJson(apiPath, init) {
  const response = await fetch(`${API_URL}${apiPath}`, init);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

async function createResources() {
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
  const subnets = await ec2.send(
    new DescribeSubnetsCommand({
      Filters: [
        { Name: 'availability-zone', Values: [AVAILABILITY_ZONE] },
        { Name: 'default-for-az', Values: ['true'] },
      ],
    }),
  );
  const subnetId = subnets.Subnets?.[0]?.SubnetId;
  if (!subnetId) throw new Error(`No default subnet in ${AVAILABILITY_ZONE}.`);

  const run = await ec2.send(
    new RunInstancesCommand({
      ImageId: imageId,
      InstanceType: INSTANCE_TYPE,
      MinCount: 1,
      MaxCount: 1,
      SubnetId: subnetId,
      TagSpecifications: nameTags('instance'),
    }),
  );
  created.instanceId = run.Instances?.[0]?.InstanceId ?? '';
  const networkInterface = await ec2.send(
    new CreateNetworkInterfaceCommand({
      SubnetId: subnetId,
      Description: resourceName,
      TagSpecifications: nameTags('network-interface'),
    }),
  );
  created.networkInterfaceId = networkInterface.NetworkInterface?.NetworkInterfaceId ?? '';
  const volume = await ec2.send(
    new CreateVolumeCommand({
      AvailabilityZone: AVAILABILITY_ZONE,
      Size: DATA_VOLUME_GIB,
      VolumeType: 'gp3',
      TagSpecifications: nameTags('volume'),
    }),
  );
  created.volumeId = volume.VolumeId ?? '';
  const address = await ec2.send(
    new AllocateAddressCommand({ Domain: 'vpc', TagSpecifications: nameTags('elastic-ip') }),
  );
  created.allocationId = address.AllocationId ?? '';
  created.publicIp = address.PublicIp ?? '';
  await sleep(SETTLE_MS);
  await ec2.send(
    new AssociateAddressCommand({
      AllocationId: created.allocationId,
      InstanceId: created.instanceId,
    }),
  );
  await ec2.send(
    new AttachVolumeCommand({
      VolumeId: created.volumeId,
      InstanceId: created.instanceId,
      Device: DATA_DEVICE,
    }),
  );
  await sleep(SETTLE_MS);
  log(
    `Created ${created.instanceId}, ${created.networkInterfaceId}, ${created.volumeId} and ${created.allocationId}`,
  );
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
      '/ec2/dashboard',
      '/ec2/instances',
      '/ec2/volumes/attach',
      '/ec2/launch-templates',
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

function menuButton(page, name) {
  return page
    .locator('button[aria-haspopup]')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .first();
}

async function chooseAction(page, item) {
  await menuButton(page, 'Actions').click();
  await page.getByRole('combobox', { name: 'Filter actions' }).fill(item);
  await page.getByRole('menuitem', { name: new RegExp(`^${item}`) }).click();
}

/** An item of an Actions menu without a filter, such as the launch template one. */
async function chooseMenuItem(page, item) {
  await menuButton(page, 'Actions').click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

/** Picks one option of the dialog's select by typing its ID into the select's filter. */
async function chooseOption(page, dialog, fieldName, optionId) {
  await dialog.getByRole('button', { name: new RegExp(fieldName) }).click();
  await page.keyboard.type(optionId);
  await dialog
    .getByRole('option', { name: new RegExp(optionId) })
    .first()
    .click();
}

async function waitFor(description, check) {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await check()) return;
    await sleep(SETTLE_MS / 3);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function showDashboard(page) {
  log('Dashboard');
  await openPage(
    page,
    `${BASE_URL}/ec2/dashboard`,
    page.getByRole('heading', { level: 2, name: 'Resources' }),
  );
  await expectTitle(page, 'Dashboard | EC2');
  const { resourceCounts } = await apiJson('/ec2/dashboard');
  await page
    .getByRole('link', { name: `Instances ${resourceCounts.instances}`, exact: true })
    .waitFor();
  await page.getByRole('rowheader', { name: AVAILABILITY_ZONE }).waitFor();
  await page.getByText('vpc-').first().waitFor();
  await screenshot(page, 'dashboard');

  log('Dashboard counter link');
  await page.getByRole('link', { name: /^Volumes \d+$/ }).click();
  await page.getByRole('heading', { level: 1, name: /Volumes/ }).waitFor();

  log('Instances (running) opens the filtered list');
  await page.goBack();
  await page.getByRole('link', { name: /^Instances \(running\) \d+$/ }).click();
  await page.getByRole('button', { name: 'Remove token Instance state = running' }).waitFor();
  await page.getByRole('link', { name: created.instanceId, exact: true }).waitFor();
  await screenshot(page, 'instances-running');

  log('Settings link opens its tab');
  await page.goBack();
  await page.getByRole('link', { name: 'EC2 Serial Console', exact: true }).click();
  const serialConsoleTab = page.getByRole('tab', { name: 'EC2 Serial Console' });
  await serialConsoleTab.waitFor();
  if ((await serialConsoleTab.getAttribute('aria-selected')) !== 'true') {
    throw new Error('The EC2 Serial Console link did not open its Settings tab.');
  }
  await screenshot(page, 'settings-serial-console');
}

/** The setting refuses launches for the whole Region, so a restore that fails has to be seen. */
async function restoreAllowedImages(settings) {
  const { allowedImages: loaded } = await apiJson('/ec2/settings/allowed-images');
  const restored = await fetch(`${API_URL}/ec2/settings/allowed-images`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ loaded, ...settings }),
  });
  if (!restored.ok) throw new Error(`Allowed AMIs were not put back: ${restored.status}`);
}

async function accountSettings(page) {
  log('Set Allowed AMIs to audit mode, then put it back');
  const { allowedImages: before } = await apiJson('/ec2/settings/allowed-images');
  await page.getByRole('tab', { name: 'Allowed AMIs' }).click();
  await page.getByRole('button', { name: 'Manage Allowed AMIs' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Audit mode' }).check();
  await dialog.locator('.ace_editor').first().waitFor();
  await screenshot(page, 'settings-allowed-amis');
  try {
    await dialog.getByRole('button', { name: 'Update', exact: true }).click();
    await expectFlash(page, 'Successfully updated Allowed AMIs.');
    await page.getByText('Audit mode', { exact: true }).waitFor();
  } finally {
    await restoreAllowedImages(before);
  }

  log('Managed resources');
  await page.getByRole('tab', { name: 'Managed resources' }).click();
  await page.getByText('Default visibility').waitFor();
  await page.getByRole('button', { name: 'Modify managed resource visibility' }).click();
  await screenshot(page, 'settings-managed-resources');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
}

async function openInstance(page) {
  await openPage(
    page,
    `${BASE_URL}/ec2/instances/${created.instanceId}`,
    page.getByRole('heading', { level: 1, name: new RegExp(created.instanceId) }),
  );
}

async function networkingActions(page) {
  await openInstance(page);

  log('Attach network interface');
  await chooseAction(page, 'Attach network interface');
  let dialog = page.getByRole('dialog', { name: 'Attach network interface' });
  await chooseOption(page, dialog, 'Network interface', created.networkInterfaceId);
  await screenshot(page, 'attach-network-interface');
  await dialog.getByRole('button', { name: 'Attach', exact: true }).click();
  await expectFlash(page, `Successfully attached network interface ${created.networkInterfaceId}`);
  await waitFor('the interface to attach', async () => {
    const described = await ec2.send(
      new DescribeNetworkInterfacesCommand({ NetworkInterfaceIds: [created.networkInterfaceId] }),
    );
    return described.NetworkInterfaces?.[0]?.Attachment?.Status === 'attached';
  });

  log('Detach network interface');
  await chooseAction(page, 'Detach network interface');
  dialog = page.getByRole('dialog', { name: 'Detach network interface' });
  await chooseOption(page, dialog, 'Network interface', created.networkInterfaceId);
  await screenshot(page, 'detach-network-interface');
  await dialog.getByRole('button', { name: 'Detach', exact: true }).click();
  await expectFlash(page, `Successfully detached network interface ${created.networkInterfaceId}`);

  log('Disassociate Elastic IP address');
  await chooseAction(page, 'Disassociate Elastic IP address');
  dialog = page.getByRole('dialog', { name: 'Disassociate Elastic IP address' });
  // The select shows the only associated address, labelled with its public IP
  await dialog.getByText(created.publicIp).first().waitFor();
  await screenshot(page, 'disassociate-elastic-ip');
  await dialog.getByRole('button', { name: 'Disassociate', exact: true }).click();
  await expectFlash(page, 'Elastic IP address disassociated successfully.');
}

async function storageActions(page) {
  log('Detach volume');
  await chooseAction(page, 'Detach volume');
  const dialog = page.getByRole('dialog', { name: 'Detach volume' });
  await dialog.getByRole('button', { name: /Volume/ }).click();
  await dialog.getByRole('option', { name: new RegExp(created.volumeId) }).waitFor();
  const rootOffered = await dialog
    .getByRole('option')
    .filter({ hasText: /\/dev\/xvda/ })
    .count();
  if (rootOffered > 0)
    throw new Error('Detach volume offers the root volume of a running instance.');
  await dialog.getByRole('option', { name: new RegExp(created.volumeId) }).click();
  await screenshot(page, 'detach-volume');
  await dialog.getByRole('button', { name: 'Detach', exact: true }).click();
  await expectFlash(page, `Successfully detached volume ${created.volumeId}.`);

  log('Attach volume link');
  await chooseAction(page, 'Attach volume');
  await page.waitForURL(new RegExp(`/ec2/volumes/attach\\?instanceId=${created.instanceId}`));
  await page.getByText(created.instanceId).first().waitFor();
  await screenshot(page, 'attach-volume-page');
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** A template with two versions through Playground's API; the create form is another area's. */
async function createLaunchTemplate() {
  const { launchTemplate } = await apiJson('/ec2/launch-templates', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      launchTemplateName: `${resourceName}-lt`,
      versionDescription: 'First version',
      data: {
        imageId: (
          await ec2.send(
            new DescribeImagesCommand({
              Owners: ['amazon'],
              Filters: [{ Name: 'name', Values: ['al2023-ami-2023*'] }],
            }),
          )
        ).Images?.[0]?.ImageId,
        instanceType: INSTANCE_TYPE,
        metadataOptions: { httpTokens: 'required' },
      },
      tags: [{ key: 'Name', value: resourceName }],
    }),
  });
  created.launchTemplateId = launchTemplate.launchTemplateId;
  await apiJson(`/ec2/launch-templates/${created.launchTemplateId}/versions`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      versionDescription: 'Second version',
      source: { launchTemplateId: created.launchTemplateId, version: '1', settings: {} },
      data: { instanceType: 't3.small' },
    }),
  });
  log(`Created launch template ${created.launchTemplateId} with 2 versions`);
}

async function launchTemplates(page) {
  await createLaunchTemplate();
  const templateId = created.launchTemplateId;

  log('Launch templates list');
  await openPage(
    page,
    `${BASE_URL}/ec2/launch-templates`,
    page.getByRole('heading', { level: 1, name: /Launch templates/ }),
  );
  await expectTitle(page, 'Launch templates | EC2');
  await page.getByRole('radio', { name: `Select ${templateId}` }).click();
  await page.getByText('Second version').first().waitFor();
  await screenshot(page, 'launch-templates-list');

  log('Launch template details');
  await page.getByRole('link', { name: templateId, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: new RegExp(templateId) }).waitFor();
  await expectTitle(page, `${templateId} | EC2`);
  await page.getByText(INSTANCE_TYPE, { exact: true }).waitFor();
  await page.getByRole('button', { name: /Version/ }).click();
  await page.getByRole('option', { name: /^2/ }).click();
  await page.getByText('t3.small', { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Advanced details' }).click();
  await page.getByText('V2 only (token required)').waitFor();
  await screenshot(page, 'launch-template-detail');

  log('Set default version');
  await chooseMenuItem(page, 'Set default version');
  let dialog = page.getByRole('dialog', { name: 'Set default version' });
  await dialog.getByRole('button', { name: 'Set as default version' }).click();
  await expectFlash(page, 'Successfully set version 2 as the default version');
  await page.getByText('2 (Default)').first().waitFor();

  log('Delete template version');
  await page.getByRole('button', { name: /Version/ }).click();
  await page.getByRole('option', { name: /^1/ }).click();
  await chooseMenuItem(page, 'Delete template version');
  dialog = page.getByRole('dialog', { name: 'Delete template version' });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Successfully deleted version 1');

  log('Delete template');
  await page.getByRole('button', { name: 'Delete template', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Delete launch template' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Successfully deleted launch template');
  await page.waitForURL(/\/ec2\/launch-templates$/);
  created.launchTemplateId = '';
  await screenshot(page, 'launch-templates-after-delete');
}

async function cleanUp() {
  const ignore = () => {};
  if (created.launchTemplateId) {
    await fetch(`${API_URL}/ec2/launch-templates/${created.launchTemplateId}`, {
      method: 'DELETE',
    }).catch(ignore);
  }
  if (created.allocationId) {
    const addresses = await ec2
      .send(new DescribeAddressesCommand({ AllocationIds: [created.allocationId] }))
      .catch(() => null);
    const associationId = addresses?.Addresses?.[0]?.AssociationId;
    if (associationId) {
      await ec2
        .send(new DisassociateAddressCommand({ AssociationId: associationId }))
        .catch(ignore);
    }
    await ec2.send(new ReleaseAddressCommand({ AllocationId: created.allocationId })).catch(ignore);
  }
  if (created.networkInterfaceId) {
    const described = await ec2
      .send(
        new DescribeNetworkInterfacesCommand({ NetworkInterfaceIds: [created.networkInterfaceId] }),
      )
      .catch(() => null);
    const attachmentId = described?.NetworkInterfaces?.[0]?.Attachment?.AttachmentId;
    if (attachmentId) {
      await ec2
        .send(new DetachNetworkInterfaceCommand({ AttachmentId: attachmentId, Force: true }))
        .catch(ignore);
      await sleep(SETTLE_MS);
    }
    await ec2
      .send(new DeleteNetworkInterfaceCommand({ NetworkInterfaceId: created.networkInterfaceId }))
      .catch(ignore);
  }
  if (created.volumeId) {
    await ec2.send(new DetachVolumeCommand({ VolumeId: created.volumeId })).catch(ignore);
    await sleep(SETTLE_MS);
    await ec2.send(new DeleteVolumeCommand({ VolumeId: created.volumeId })).catch(ignore);
  }
  if (!created.instanceId) return;
  // Playground's terminate deletes the root volume, which the emulator leaves in-use
  await apiJson('/ec2/instances/terminate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instanceIds: [created.instanceId] }),
  }).catch(async () => {
    await ec2.send(new TerminateInstancesCommand({ InstanceIds: [created.instanceId] }));
  });
  await sleep(SETTLE_MS);
  const instances = await ec2.send(
    new DescribeInstancesCommand({ InstanceIds: [created.instanceId] }),
  );
  const rootVolumeIds = (instances.Reservations?.[0]?.Instances?.[0]?.BlockDeviceMappings ?? [])
    .map((mapping) => mapping.Ebs?.VolumeId)
    .filter(Boolean);
  for (const volumeId of rootVolumeIds) {
    const volumes = await ec2
      .send(new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [volumeId] }] }))
      .catch(() => null);
    if (volumes?.Volumes?.[0]?.State !== 'in-use') continue;
    await ec2.send(new DetachVolumeCommand({ VolumeId: volumeId })).catch(ignore);
    await sleep(SETTLE_MS);
    await ec2.send(new DeleteVolumeCommand({ VolumeId: volumeId })).catch(ignore);
    log(`Deleted the leftover root volume ${volumeId}`);
  }
  log('Cleaned up');
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await createResources();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await showDashboard(page);
    await accountSettings(page);
    await networkingActions(page);
    await storageActions(page);
    await launchTemplates(page);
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
  console.error(`[ec2-dashboard smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
