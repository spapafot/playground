// Browser smoke test for the EC2 load balancing screens: target groups, Application and Classic
// Load Balancers and trust stores. Needs the API, the web dev server and the emulator running.
// It launches one instance with the SDK as a target, uploads a generated CA bundle to a new
// bucket through the API, creates a web ACL with the SDK, imports a generated certificate with an
// HTTPS listener, creates everything else through the forms, deletes it through the UI and cleans
// up what is left. Usage: node scripts/smoke/ec2-load-balancing.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { ACMClient, DeleteCertificateCommand, ListCertificatesCommand } from '@aws-sdk/client-acm';
import {
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { createCaCertificate, createRevocationList } from './lib/test-certificates.mjs';
import { createWebAcl, useLoadBalancerFeatures } from './lib/ec2-load-balancing-features.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const AVAILABILITY_ZONE = 'us-east-1a';
const STEP_TIMEOUT_MS = 20_000;
// A target is healthy only when something answers the health checks
const WEB_SERVER_USER_DATA = '#!/bin/bash\ndnf install -y httpd\nsystemctl enable --now httpd\n';
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const CA_KEY = 'ca/bundle.pem';
const CRL_KEY = 'crl/revoked.pem';
const CA_NAME = 'lc-ec2-lb-smoke-ca';

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-load-balancing');
mkdirSync(screenshotDirectory, { recursive: true });

// Load balancer, target group and trust store names have at most 32 characters
const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const albName = `lc-ec2-lb-alb-${suffix}`;
const classicName = `lc-ec2-lb-clb-${suffix}`;
const targetGroupName = `lc-ec2-lb-tg-${suffix}`;
const trustStoreName = `lc-ec2-lb-ts-${suffix}`;
const certificateDomain = `lc-ec2-lb-${suffix}.example.com`;
const bucketName = `lc-ec2-lb-ca-${suffix}`;
const webAclName = `lc-ec2-lb-acl-${suffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let instanceId = '';
let rootVolumeId = '';
let bucketCreated = false;
let webAcl = null;
let albUrl = null;

function log(message) {
  console.log(`[ec2-load-balancing smoke] ${message}`);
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

const clientSettings = {
  endpoint: EMULATOR_ENDPOINT,
  region: REGION,
  credentials: readCredentials(),
  requestHandler: new NodeHttpHandler({
    httpsAgent: new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) }),
  }),
  disableHostPrefix: true,
};
const ec2 = new EC2Client(clientSettings);
const acm = new ACMClient(clientSettings);

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function api(method, apiPath, body, contentType = 'application/json') {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': contentType },
    body:
      body === undefined
        ? undefined
        : contentType === 'application/json'
          ? JSON.stringify(body)
          : body,
  });
  return response;
}

async function uploadPem(key, text) {
  const response = await api(
    'PUT',
    `/s3/buckets/${bucketName}/object?key=${encodeURIComponent(key)}`,
    text,
    'application/x-pem-file',
  );
  if (!response.ok) throw new Error(`${key} was refused: ${await response.text()}`);
}

async function prepare() {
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
      UserData: Buffer.from(WEB_SERVER_USER_DATA).toString('base64'),
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: `lc-ec2-lb-target-${suffix}` }] },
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
  log(`Launched ${instanceId} with root volume ${rootVolumeId}`);

  const bucket = await api('POST', '/s3/buckets', { name: bucketName });
  if (!bucket.ok) throw new Error(`The bucket was refused: ${await bucket.text()}`);
  bucketCreated = true;
  const ca = createCaCertificate(CA_NAME);
  await uploadPem(CA_KEY, ca.certificate);
  await uploadPem(CRL_KEY, createRevocationList(CA_NAME, ca.privateKey, [7, 9]));
  log(`Uploaded a CA bundle and a revocation list to s3://${bucketName}`);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const request = response.request();
    if (!response.url().includes('/api/') || response.status() < 400) return;
    recordProblem(`API ${request.method()} ${response.url()} -> ${response.status()}`);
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
      '/ec2/load-balancers',
      '/ec2/load-balancers/create',
      '/ec2/load-balancers/create/application',
      '/ec2/load-balancers/create/classic',
      '/ec2/target-groups',
      '/ec2/target-groups/create',
      '/ec2/trust-stores',
      '/ec2/trust-stores/create',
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

async function chooseTargetGroup(page) {
  await page
    .getByRole('button', { name: /Select a target group/ })
    .first()
    .click();
  await page.getByRole('option', { name: new RegExp(targetGroupName) }).click();
}

async function createTargetGroup(page) {
  log('Create target group');
  await openPage(
    page,
    `${BASE_URL}/ec2/target-groups/create`,
    page.getByRole('heading', { level: 1, name: 'Create target group' }),
  );
  await page.getByText('(default)').first().waitFor();
  await page.getByLabel('Target group name').fill(targetGroupName);
  await screenshot(page, 'target-group-step-1');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('checkbox', { name: `Select ${instanceId}` }).check();
  await page.getByRole('button', { name: 'Include as pending below' }).click();
  await page.getByRole('cell', { name: instanceId }).last().waitFor();
  await screenshot(page, 'target-group-step-2');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await screenshot(page, 'target-group-step-3');
  await page.getByRole('button', { name: 'Create target group', exact: true }).click();
  await expectFlash(page, `Successfully created target group: ${targetGroupName}`);
  await page.getByRole('heading', { level: 1, name: targetGroupName }).waitFor();
  await page.getByText('Unused').last().waitFor();
  await screenshot(page, 'target-group-details');
}

async function createApplicationLoadBalancer(page) {
  log('Compare and select load balancer type');
  await openPage(
    page,
    `${BASE_URL}/ec2/load-balancers`,
    page.getByRole('heading', { level: 1, name: /Load balancers/ }),
  );
  await expectTitle(page, 'Load balancers | EC2');
  // The empty state of the table has a second create button
  await page.getByRole('button', { name: 'Create load balancer', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Compare and select load balancer type' }).waitFor();
  await screenshot(page, 'load-balancer-types');

  log('Create Application Load Balancer');
  await page.getByRole('button', { name: 'Create Application Load Balancer' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create Application Load Balancer' }).waitFor();
  await page.getByLabel('Load balancer name').fill(albName);
  await page.getByRole('checkbox', { name: /us-east-1a/ }).check();
  await page.getByRole('checkbox', { name: /us-east-1b/ }).check();
  await page.getByRole('button', { name: /^Remove default/ }).waitFor();
  await chooseTargetGroup(page);
  await page.getByRole('checkbox', { name: /^Amazon CloudFront/ }).check();
  await screenshot(page, 'create-application-load-balancer');
  await page.getByRole('button', { name: 'Create load balancer', exact: true }).click();
  await expectFlash(page, `Successfully created load balancer: ${albName}`);
  await page.getByRole('heading', { level: 1, name: albName }).waitFor();
  await page.getByText('Active', { exact: true }).first().waitFor();
  await page.getByText('HTTP:80', { exact: true }).waitFor();
  await expectProtectedDistribution();
  await screenshot(page, 'application-load-balancer');

  log('Listener rules and the other tabs');
  await page.getByRole('radio', { name: 'Select HTTP:80' }).check();
  await page.getByText('If no other rule applies').waitFor();
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add rule' }).waitFor();
  await page.getByLabel('Name - optional').fill('api');
  await page.getByLabel('Priority').fill('10');
  await page.getByLabel('Path value 1').fill('/api/*');
  await page.getByRole('button', { name: 'Add condition' }).click();
  await page.getByRole('menuitem', { name: 'Query string' }).click();
  await page.getByLabel('Query string key 1').fill('version');
  await page.getByLabel('Query string value 1').fill('2');
  await chooseTargetGroup(page);
  await screenshot(page, 'add-rule');
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  await expectFlash(page, 'Successfully added the rule.');
  await page.getByText('Query string is version=2').waitFor();
  await screenshot(page, 'listener-rules');
  await page.getByRole('button', { name: 'Reprioritize rules' }).click();
  await page.getByLabel('Priority of the rule with priority 10').fill('5');
  await screenshot(page, 'reprioritize-rules');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Successfully saved the rule priorities.');
  await page.getByRole('radio', { name: 'Select rule 5' }).waitFor();
  for (const [tab, readyText] of [
    ['Network mapping', 'Mappings'],
    ['Security', 'Security group ID'],
    ['Attributes', 'Deletion protection'],
    ['Tags', 'Manage tags'],
  ]) {
    await page.getByRole('tab', { name: tab }).click();
    await page.getByText(readyText).first().waitFor();
    await screenshot(page, `load-balancer-tab-${tab.toLowerCase().replaceAll(' ', '-')}`);
  }
}

async function addSecureListener(page) {
  log('HTTPS listener with an imported certificate');
  const imported = createCaCertificate(certificateDomain);
  await page.getByRole('tab', { name: 'Listeners and rules' }).click();
  await page.getByRole('button', { name: 'Add listener' }).click();
  await page.getByRole('heading', { level: 1, name: 'Add listener' }).waitFor();
  await page.getByRole('button', { name: /^Protocol/ }).click();
  await page.getByRole('option', { name: 'HTTPS', exact: true }).click();
  await page.getByLabel('Port', { exact: true }).fill('443');
  await page.getByText('Return fixed response').click();
  await page.getByLabel('Response body').fill('Not here');
  await page.getByRole('button', { name: 'Import certificate' }).click();
  await page.getByLabel('Certificate private key').fill(imported.privateKey);
  await page.getByLabel('Certificate body').fill(imported.certificate);
  await screenshot(page, 'add-https-listener');
  await page.getByRole('button', { name: 'Add listener', exact: true }).click();
  await expectFlash(page, 'Successfully added the listener.');
  await page.getByRole('radio', { name: 'Select HTTPS:443' }).check();
  await page.getByRole('heading', { name: /^Listener certificates/ }).waitFor();
  await screenshot(page, 'listener-certificates');

  log('Edit the listener');
  await page.getByRole('button', { name: 'Edit listener' }).click();
  await page.getByRole('heading', { level: 1, name: 'Edit listener HTTPS:443' }).waitFor();
  await page.getByLabel('Response code').fill('404');
  await screenshot(page, 'edit-listener');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Successfully saved listener HTTPS:443.');
  await page.getByText('Return fixed response: 404').first().waitFor();

  const answer = await api('GET', `/ec2/load-balancers/elbv2/${albName}/url`);
  ({ url: albUrl } = await answer.json());
  if (albUrl) await page.getByRole('link', { name: `Open ${albUrl}` }).waitFor();
  else log('The listener ports are not published here, so the DNS name is no link.');
  await screenshot(page, 'load-balancer-link');
}

async function useFeatures(page) {
  webAcl = await createWebAcl(clientSettings, webAclName);
  await useLoadBalancerFeatures({
    page,
    log,
    flash: (text) => expectFlash(page, text),
    screenshot: (label) => screenshot(page, label),
    targetGroupName,
    webAclName,
    url: albUrl,
  });
}

async function checkTargetHealth(page) {
  log('Target health');
  await openPage(
    page,
    `${BASE_URL}/ec2/target-groups/${targetGroupName}`,
    page.getByRole('heading', { level: 1, name: targetGroupName }),
  );
  await page.getByRole('row').filter({ hasText: instanceId }).getByText('Healthy').waitFor();
  await screenshot(page, 'target-group-healthy');
}

async function createClassicLoadBalancer(page) {
  log('Create Classic Load Balancer');
  await openPage(
    page,
    `${BASE_URL}/ec2/load-balancers/create`,
    page.getByRole('heading', { name: 'Compare and select load balancer type' }),
  );
  await page.getByText('Classic Load Balancer - previous generation').click();
  await page.getByRole('button', { name: 'Create Classic Load Balancer' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create Classic Load Balancer' }).waitFor();
  await page.getByLabel('Load balancer name').fill(classicName);
  await page.getByRole('checkbox', { name: /us-east-1a/ }).check();
  await page.getByRole('button', { name: /^Remove default/ }).waitFor();
  await page.getByRole('button', { name: 'Add instances' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add instances' });
  await dialog.getByRole('checkbox', { name: `Select ${instanceId}` }).check();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await screenshot(page, 'create-classic-load-balancer');
  await page.getByRole('button', { name: 'Create load balancer', exact: true }).click();
  await expectFlash(page, `Successfully created load balancer: ${classicName}`);
  await page.getByRole('heading', { level: 1, name: classicName }).waitFor();
  await screenshot(page, 'classic-load-balancer');

  log('Give an HTTPS listener another certificate');
  const fillCertificate = async (dialog) => {
    const imported = createCaCertificate(certificateDomain);
    await dialog.getByRole('button', { name: 'Import certificate' }).click();
    await dialog.getByLabel('Certificate private key').fill(imported.privateKey);
    await dialog.getByLabel('Certificate body').fill(imported.certificate);
  };
  await page.getByRole('button', { name: 'Add listener' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add listener' });
  await addDialog.getByRole('button', { name: /^Listener protocol/ }).click();
  await page.getByRole('option', { name: 'HTTPS', exact: true }).click();
  await addDialog.getByLabel('Listener port').fill('443');
  await fillCertificate(addDialog);
  await addDialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expectFlash(page, 'Successfully added the listener.');
  await page.getByRole('radio', { name: 'Select HTTPS:443' }).check();
  await page.getByRole('button', { name: 'Change certificate' }).click();
  const certificateDialog = page.getByRole('dialog', { name: 'Change certificate' });
  await screenshot(page, 'classic-change-certificate');
  await fillCertificate(certificateDialog);
  await certificateDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Successfully changed the certificate of listener HTTPS:443.');

  await page.getByRole('tab', { name: 'Health checks' }).click();
  await page.getByText('HTTP:80/index.html').waitFor();
  await page.getByRole('tab', { name: 'Target instances' }).click();
  await page.getByText('OutOfService').waitFor();
  await screenshot(page, 'classic-target-instances');
}

async function showList(page) {
  log('Load balancers list and split panel');
  await openPage(page, `${BASE_URL}/ec2/load-balancers`, page.getByRole('link', { name: albName }));
  await page.getByRole('link', { name: classicName }).waitFor();
  await screenshot(page, 'load-balancers-list');
  await page.getByRole('checkbox', { name: `Select ${albName}` }).check();
  await page.getByRole('tab', { name: 'Listeners and rules' }).first().waitFor();
  await screenshot(page, 'load-balancers-split-panel');
  await page.getByRole('checkbox', { name: `Select ${albName}` }).uncheck();
}

async function createTrustStore(page) {
  log('Create trust store');
  await openPage(
    page,
    `${BASE_URL}/ec2/trust-stores/create`,
    page.getByRole('heading', { level: 1, name: 'Create trust store' }),
  );
  await page.getByPlaceholder('Enter trust store name').fill(trustStoreName);
  await page.getByRole('textbox', { name: 'S3 URI' }).fill(`s3://${bucketName}/${CA_KEY}`);
  await page.getByRole('button', { name: 'Add new CRL' }).click();
  const crlUri = `s3://${bucketName}/${CRL_KEY}`;
  await page.getByRole('textbox', { name: 'S3 URI of CRL 1' }).fill(crlUri);
  await screenshot(page, 'create-trust-store');
  await page.getByRole('button', { name: 'Create trust store', exact: true }).click();
  await expectFlash(page, `Successfully created trust store: ${trustStoreName}`);
  await page.getByRole('heading', { level: 1, name: trustStoreName }).waitFor();
  await page.getByText('Active', { exact: true }).waitFor();
  await screenshot(page, 'trust-store-details');

  log('Download the CA bundle, then add and remove a revocation list');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Download CA bundle' }).click();
  const fileName = (await download).suggestedFilename();
  if (fileName !== `${trustStoreName}-ca-bundle.pem`) problems.push(`downloaded ${fileName}`);
  await page.getByRole('tab', { name: 'Certificate revocation lists' }).click();
  await page.getByRole('radio', { name: 'Select revocation 1' }).waitFor();
  await page.getByRole('button', { name: 'Add CRL', exact: true }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add certificate revocation list' });
  await addDialog.getByRole('textbox', { name: 'S3 URI' }).fill(crlUri);
  await screenshot(page, 'add-revocation-list');
  await addDialog.getByRole('button', { name: 'Add CRL', exact: true }).click();
  await expectFlash(page, 'Successfully added certificate revocation list 2.');
  await page.getByRole('radio', { name: 'Select revocation 2' }).check();
  await screenshot(page, 'revocation-lists');
  await page.getByRole('button', { name: 'Remove CRL' }).click();
  await page
    .getByRole('dialog', { name: 'Remove certificate revocation list' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  await expectFlash(page, 'Successfully removed certificate revocation list 2.');
  await openPage(
    page,
    `${BASE_URL}/ec2/trust-stores`,
    page.getByRole('link', { name: trustStoreName }),
  );
  await screenshot(page, 'trust-stores-list');
}

async function deleteEverything(page) {
  log('Delete the trust store');
  await page.getByRole('radio', { name: `Select ${trustStoreName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete trust store' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expectFlash(page, `Successfully deleted trust store ${trustStoreName}`);

  for (const name of [albName, classicName]) {
    log(`Delete ${name}`);
    await openPage(page, `${BASE_URL}/ec2/load-balancers`, page.getByRole('link', { name }));
    await page.getByRole('checkbox', { name: `Select ${name}` }).check();
    await page.getByRole('button', { name: 'Actions for load balancers' }).click();
    await page.getByRole('menuitem', { name: 'Delete load balancer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete load balancer' });
    await dialog.getByRole('textbox').fill('confirm');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expectFlash(page, `Successfully deleted load balancer ${name}`);
  }

  log('Delete the target group');
  await openPage(
    page,
    `${BASE_URL}/ec2/target-groups`,
    page.getByRole('link', { name: targetGroupName }),
  );
  await page.getByRole('checkbox', { name: `Select ${targetGroupName}` }).check();
  await page.getByRole('button', { name: 'Actions for target groups' }).click();
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete target group' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expectFlash(page, `Successfully deleted target group ${targetGroupName}`);
}

async function deleteImportedCertificate() {
  const listed = await acm.send(new ListCertificatesCommand({ MaxItems: 1000 }));
  for (const certificate of listed.CertificateSummaryList ?? []) {
    if (certificate.DomainName !== certificateDomain) continue;
    await acm.send(new DeleteCertificateCommand({ CertificateArn: certificate.CertificateArn }));
    log('Deleted the imported certificate');
  }
}

/** The distributions that the form of the load balancer made. */
async function listOwnDistributions() {
  const { distributions = [] } = await (await api('GET', '/cloudfront/distributions')).json();
  return distributions.filter(({ name }) => name === albName);
}

async function readWebAclArn(distributionId) {
  const response = await api('GET', `/cloudfront/distributions/${distributionId}/protections`);
  const { protections } = await response.json();
  return protections?.webAcl?.arn;
}

async function expectProtectedDistribution() {
  const [distribution] = await listOwnDistributions();
  const webAclArn = distribution && (await readWebAclArn(distribution.id));
  if (!webAclArn?.includes('/CreatedByCloudFront-')) {
    throw new Error(`The distribution of ${albName} has no web ACL of its own`);
  }
}

/** With the web ACL that was made for it: a distribution leaves it behind. */
async function deleteDistribution() {
  for (const { id } of await listOwnDistributions()) {
    const webAclArn = await readWebAclArn(id);
    await api('PUT', `/cloudfront/distributions/${id}/state`, { isEnabled: false });
    const deleted = await api('DELETE', `/cloudfront/distributions/${id}`);
    if (!deleted.ok) throw new Error(await deleted.text());
    if (!webAclArn) continue;
    const webAclKey = webAclArn.split('/').slice(-2).join('/');
    const deletedWebAcl = await api('DELETE', `/waf/web-acls/global/${webAclKey}`);
    if (!deletedWebAcl.ok) throw new Error(await deletedWebAcl.text());
  }
}

async function cleanUp() {
  await deleteDistribution().catch((error) =>
    log(`Distribution or its web ACL kept: ${error.message}`),
  );
  await api('DELETE', `/ec2/trust-stores/${trustStoreName}`).catch(() => {});
  await api('DELETE', `/ec2/load-balancers/elbv2/${albName}`).catch(() => {});
  await api('DELETE', `/ec2/load-balancers/classic/${classicName}`).catch(() => {});
  await sleep(SETTLE_MS);
  await api('DELETE', `/ec2/target-groups/${targetGroupName}`).catch(() => {});
  await webAcl?.remove().catch((error) => log(`Web ACL kept: ${error.message}`));
  await deleteImportedCertificate().catch((error) => log(`Certificate kept: ${error.message}`));
  if (bucketCreated) {
    await api('POST', `/s3/buckets/${bucketName}/empty`).catch(() => {});
    await api('DELETE', `/s3/buckets/${bucketName}`).catch(() => {});
  }
  if (!instanceId) return;
  await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] })).catch(() => {});
  if (!rootVolumeId) return;
  const volumeState = async () =>
    (
      await ec2.send(
        new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [rootVolumeId] }] }),
      )
    ).Volumes?.[0]?.State;
  await sleep(SETTLE_MS);
  if ((await volumeState()) === 'in-use') {
    await ec2
      .send(new DetachVolumeCommand({ VolumeId: rootVolumeId, Force: true }))
      .catch(() => {});
    await sleep(SETTLE_MS);
  }
  if ((await volumeState()) === 'available') {
    await ec2.send(new DeleteVolumeCommand({ VolumeId: rootVolumeId }));
    log(`Deleted the root volume ${rootVolumeId}`);
  }
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  await prepare();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await createTargetGroup(page);
    await createApplicationLoadBalancer(page);
    await addSecureListener(page);
    await useFeatures(page);
    await checkTargetHealth(page);
    await createClassicLoadBalancer(page);
    await showList(page);
    await createTrustStore(page);
    await deleteEverything(page);
    // Fails while the web ACL still protects a load balancer
    await webAcl.remove();
    webAcl = null;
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
  console.error(`[ec2-load-balancing smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
