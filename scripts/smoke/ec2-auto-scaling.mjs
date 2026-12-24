// Browser smoke test for the EC2 Auto Scaling groups screens: the list, the create wizard, the
// detail page with its tabs, the instance maintenance policy, Edit group size (scale out and in),
// Create dynamic scaling policy, a predictive scaling policy, the features in
// lib/ec2-auto-scaling-features.mjs and Delete. Needs the API, the web dev server and the emulator
// running. It creates its own launch template, target group, topic and alarm with the SDK and
// removes everything it made at the end.
// Usage: node scripts/smoke/ec2-auto-scaling.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_DIR (default ~/.aws/emulator).
import { mkdirSync, readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  AutoScalingClient,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
} from '@aws-sdk/client-auto-scaling';
import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  PutMetricAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateLaunchTemplateCommand,
  DeleteLaunchTemplateCommand,
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeSubnetsCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import {
  CreateTargetGroupCommand,
  DeleteTargetGroupCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { CreateTopicCommand, DeleteTopicCommand, SNSClient } from '@aws-sdk/client-sns';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { chromium } from 'playwright-core';

import { useGroupFeatures } from './lib/ec2-auto-scaling-features.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const EMULATOR_PORT = new URL(EMULATOR_ENDPOINT).port;
const REGION = 'us-east-1';
// t3.micro is offered in us-east-1a and us-east-1b only, so the group stays in those zones
const INSTANCE_TYPE = 't3.micro';
const ZONES = ['us-east-1a', 'us-east-1b'];
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_MS = 1500;
const MAX_TARGET_GROUP_NAME = 32;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

const emulatorDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  EMULATOR_PORT,
);
// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-auto-scaling');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const groupName = `lc-ec2-asg-smoke-${suffix}`;
const templateName = `lc-ec2-asg-smoke-${suffix}-lt`;
const targetGroupName = `lc-ec2-asg-${suffix}`.slice(0, MAX_TARGET_GROUP_NAME);
const policyName = 'lc network out';
const predictivePolicyName = 'lc cpu ahead';
const topicName = `lc-ec2-asg-smoke-${suffix}-topic`;
const alarmName = `lc-ec2-asg-smoke-${suffix}-alarm`;
const ALARM_THRESHOLD = 70;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let launchTemplateId = '';
let targetGroupArn = '';
let topicArn = '';
const seenInstanceIds = new Set();

function log(message) {
  console.log(`[ec2-auto-scaling smoke] ${message}`);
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

const clientConfig = {
  endpoint: EMULATOR_ENDPOINT,
  region: REGION,
  credentials: readCredentials(),
  requestHandler: new NodeHttpHandler({
    httpsAgent: new https.Agent({ ca: readFileSync(path.join(emulatorDirectory, 'ca.pem')) }),
  }),
  disableHostPrefix: true,
};
const ec2 = new EC2Client(clientConfig);
const elbv2 = new ElasticLoadBalancingV2Client(clientConfig);
const autoScaling = new AutoScalingClient(clientConfig);
const cloudWatch = new CloudWatchClient(clientConfig);
const sns = new SNSClient(clientConfig);

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function api(method, apiPath) {
  const response = await fetch(`${API_URL}${apiPath}`, { method });
  if (!response.ok) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

async function rememberGroupInstances() {
  const { autoScalingGroup } = await api(
    'GET',
    `/ec2/auto-scaling-groups/${encodeURIComponent(groupName)}`,
  );
  for (const instance of autoScalingGroup.instances) seenInstanceIds.add(instance.instanceId);
  return autoScalingGroup;
}

async function createFixtures() {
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
  const template = await ec2.send(
    new CreateLaunchTemplateCommand({
      LaunchTemplateName: templateName,
      VersionDescription: 'smoke version',
      LaunchTemplateData: { ImageId: imageId, InstanceType: INSTANCE_TYPE },
    }),
  );
  launchTemplateId = template.LaunchTemplate?.LaunchTemplateId ?? '';
  const subnets = await ec2.send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
  );
  const vpcId = subnets.Subnets?.[0]?.VpcId;
  const targetGroup = await elbv2.send(
    new CreateTargetGroupCommand({
      Name: targetGroupName,
      Protocol: 'HTTP',
      Port: 80,
      VpcId: vpcId,
      TargetType: 'instance',
    }),
  );
  targetGroupArn = targetGroup.TargetGroups?.[0]?.TargetGroupArn ?? '';
  const topic = await sns.send(new CreateTopicCommand({ Name: topicName }));
  topicArn = topic.TopicArn ?? '';
  await cloudWatch.send(
    new PutMetricAlarmCommand({
      AlarmName: alarmName,
      Namespace: 'AWS/EC2',
      MetricName: 'CPUUtilization',
      Dimensions: [{ Name: 'AutoScalingGroupName', Value: groupName }],
      Statistic: 'Average',
      Period: 60,
      EvaluationPeriods: 1,
      Threshold: ALARM_THRESHOLD,
      ComparisonOperator: 'GreaterThanThreshold',
      // Without data the alarm stays quiet, so only the test runs the policy
      TreatMissingData: 'ignore',
    }),
  );
  log(`Created launch template ${templateName}, target group ${targetGroupName}, topic and alarm`);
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
      '/ec2/auto-scaling-groups',
      '/ec2/auto-scaling-groups/create',
      '/ec2/auto-scaling-groups/lc-ec2-asg-missing',
      '/ec2/auto-scaling-groups/lc-ec2-asg-missing/scaling-policies/create',
      '/ec2/auto-scaling-groups/lc-ec2-asg-missing/predictive-scaling-policies/create',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectTitle(page, prefix) {
  const title = await page.title();
  if (!title.startsWith(prefix)) throw new Error(`Unexpected document title: ${title}`);
}

async function flash(page, text) {
  await page.getByText(text, { exact: true }).first().waitFor();
}

async function next(page) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
}

async function openTab(page, name) {
  await page.getByRole('tab', { name, exact: true }).click();
}

/** Waits until the group lists this many instances, all InService and running in EC2. */
async function waitForRunningInstances(count) {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  for (;;) {
    const group = await rememberGroupInstances();
    const running = group.instances.filter(
      (instance) => instance.lifecycleState === 'InService' && instance.ec2State === 'running',
    );
    if (running.length === count && group.instances.length === count) return group;
    if (Date.now() > deadline) {
      throw new Error(`The group did not reach ${count} running instance(s)`);
    }
    await sleep(SETTLE_MS / 3);
  }
}

async function openWizardFromTemplate(page) {
  log('The create wizard from the link of a launch template');
  await openPage(
    page,
    `${BASE_URL}/ec2/auto-scaling-groups/create?launchTemplateId=${launchTemplateId}&version=1`,
    page.getByRole('button', { name: new RegExp(`^Launch template.*${templateName}`) }),
  );
  await page.getByRole('button', { name: /^Version 1/ }).waitFor();
  await page.getByText('smoke version').waitFor();
}

async function createGroup(page) {
  log('Auto Scaling groups list and the create wizard');
  await openPage(
    page,
    `${BASE_URL}/ec2/auto-scaling-groups`,
    page.getByRole('heading', { level: 1, name: /Auto Scaling groups/ }),
  );
  await expectTitle(page, 'Auto Scaling groups | EC2');
  await screenshot(page, 'list');
  await page.getByRole('button', { name: 'Create Auto Scaling group' }).first().click();

  // Step 1
  await page.getByRole('textbox', { name: 'Auto Scaling group name' }).fill(groupName);
  await page.getByRole('button', { name: /^Launch template/ }).click();
  await page.getByRole('option', { name: new RegExp(templateName) }).click();
  await page.getByText('smoke version').waitFor();
  await expectTitle(page, 'Create Auto Scaling group | EC2');
  await screenshot(page, 'wizard-launch-template');
  await next(page);

  // Step 2: the default VPC is preselected
  await page.getByRole('button', { name: /Availability Zones and subnets/ }).click();
  for (const zone of ZONES) {
    await page.getByRole('option', { name: new RegExp(`^${zone} \\|`) }).click();
  }
  await page.keyboard.press('Escape');
  await screenshot(page, 'wizard-launch-options');
  await next(page);

  // Step 3
  await page.getByRole('radio', { name: /Attach to an existing load balancer/ }).check();
  await page.getByRole('button', { name: /Existing load balancer target groups/ }).click();
  await page.getByRole('option', { name: new RegExp(targetGroupName) }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: /Turn on Elastic Load Balancing/ }).check();
  await screenshot(page, 'wizard-integrations');
  await next(page);

  // Step 4
  await page.getByRole('spinbutton', { name: 'Min desired capacity' }).fill('0');
  await page.getByRole('spinbutton', { name: 'Max desired capacity' }).fill('2');
  await page.getByRole('radio', { name: /Target tracking scaling policy/ }).check();
  await page.getByRole('radio', { name: /^Launch before terminating/ }).check();
  await screenshot(page, 'wizard-group-size');
  await next(page);

  // Step 5
  await page.getByRole('button', { name: 'Add notification', exact: true }).waitFor();
  await next(page);

  // Step 6
  await page.getByRole('button', { name: 'Add tag', exact: true }).click();
  await page.getByPlaceholder('Enter key').fill('Name');
  await page.getByPlaceholder('Enter value').fill(`${groupName}-instance`);
  await screenshot(page, 'wizard-tags');
  await next(page);

  await page.getByRole('heading', { name: /Step 1: Choose launch template/ }).waitFor();
  await screenshot(page, 'wizard-review');
  await page.getByRole('button', { name: 'Create Auto Scaling group' }).click();
  await flash(page, `Successfully created Auto Scaling group ${groupName}.`);
  await page.getByRole('link', { name: groupName, exact: true }).waitFor();
  await waitForRunningInstances(1);
  await page.getByRole('button', { name: 'Refresh Auto Scaling groups' }).click();
  await screenshot(page, 'list-with-group');
}

async function showDetail(page) {
  log('Detail page and its tabs');
  await page.getByRole('link', { name: groupName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: groupName }).waitFor();
  await expectTitle(page, `${groupName} | EC2`);
  await page.getByText('smoke version').waitFor();
  await screenshot(page, 'detail-details');
  await openTab(page, 'Instance management');
  await page.getByText('Running', { exact: true }).first().waitFor();
  await screenshot(page, 'detail-instances');
  await openTab(page, 'Activity');
  await page
    .getByText(/Launching a new EC2 instance/)
    .first()
    .waitFor();
  await screenshot(page, 'detail-activity');
  await openTab(page, 'Tags');
  await page.getByText(`${groupName}-instance`).waitFor();
  await openTab(page, 'Automatic scaling');
  await page.getByText('As required to maintain Average CPU utilization at 50').waitFor();
  await screenshot(page, 'detail-automatic-scaling');
}

async function removeMaintenancePolicy(page) {
  log('Change and remove the instance maintenance policy');
  await openTab(page, 'Details');
  await page.getByText('110%', { exact: true }).waitFor();
  const change = async (behavior) => {
    await page.getByRole('button', { name: 'Edit instance maintenance policy' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit instance maintenance policy' });
    await dialog.getByRole('radio', { name: behavior }).check();
    await screenshot(page, 'edit-maintenance-policy');
    await dialog.getByRole('button', { name: 'Update' }).click();
    await dialog.waitFor({ state: 'hidden' });
    return (await rememberGroupInstances()).instanceMaintenancePolicy;
  };
  const custom = await change(/^Custom policy/);
  if (custom?.minHealthyPercentage !== 90 || custom.maxHealthyPercentage !== 110) {
    throw new Error(`Unexpected maintenance policy: ${JSON.stringify(custom)}`);
  }
  if ((await change(/^No instance maintenance policy/)) !== null) {
    throw new Error('The group still has a maintenance policy');
  }
}

async function editGroupSize(page, desiredCapacity) {
  await openTab(page, 'Details');
  await page.getByRole('button', { name: 'Edit group details' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit group size' });
  await dialog
    .getByRole('spinbutton', { name: 'Desired capacity', exact: true })
    .fill(String(desiredCapacity));
  await dialog.getByRole('button', { name: 'Update' }).click();
  // The dialog closes once the API answered; the flash of an earlier edit may still be shown
  await dialog.waitFor({ state: 'hidden' });
  await flash(page, `Successfully updated Auto Scaling group ${groupName}.`);
  await waitForRunningInstances(desiredCapacity);
}

async function scaleOutAndIn(page) {
  log('Edit group size: scale out to 2, then in to 1');
  await editGroupSize(page, 2);
  await openTab(page, 'Instance management');
  await page.getByRole('heading', { name: /Instances \(2\)/ }).waitFor();
  await screenshot(page, 'detail-scaled-out');
  const before = [...seenInstanceIds];
  await editGroupSize(page, 1);
  const group = await rememberGroupInstances();
  const removed = before.filter(
    (instanceId) => !group.instances.some((instance) => instance.instanceId === instanceId),
  );
  const leftover = await rootVolumesOf(removed);
  if (leftover.length > 0) throw new Error(`Scale-in left root volumes: ${leftover.join(', ')}`);
  await openTab(page, 'Activity');
  await page
    .getByText(/Terminating EC2 instance/)
    .first()
    .waitFor();
  await screenshot(page, 'detail-activity-scaled-in');
}

async function createPolicy(page) {
  log('Create dynamic scaling policy');
  await openTab(page, 'Automatic scaling');
  await page.getByRole('button', { name: 'Create dynamic scaling policy' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create dynamic scaling policy' }).waitFor();
  await page.getByRole('textbox', { name: 'Scaling policy name' }).fill(policyName);
  await page.getByRole('button', { name: /^Metric type/ }).click();
  await page.getByRole('option', { name: 'Average network out (bytes)' }).click();
  await page.getByRole('spinbutton', { name: 'Target value' }).fill('1000000');
  await screenshot(page, 'create-policy');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(page, `Successfully created scaling policy ${policyName}.`);
  await openTab(page, 'Automatic scaling');
  await page.getByText('As required to maintain Average network out (bytes) at 1000000').waitFor();
}

async function usePredictivePolicy(page) {
  log('Create, edit and delete a predictive scaling policy');
  await page.getByRole('button', { name: 'Create predictive scaling policy' }).click();
  await page.getByRole('heading', { level: 1, name: 'Create predictive scaling policy' }).waitFor();
  await page.getByRole('textbox', { name: 'Policy name' }).fill(predictivePolicyName);
  await page.getByRole('checkbox', { name: /^Increase the maximum capacity/ }).check();
  await screenshot(page, 'create-predictive-policy');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(page, `Successfully created scaling policy ${predictivePolicyName}.`);

  await openTab(page, 'Automatic scaling');
  await page.getByRole('button', { name: 'Forecast for the next 48 hours' }).click();
  await page.getByText('No forecast yet').waitFor();
  await screenshot(page, 'predictive-policy');
  const openAction = async (name) => {
    await page.getByRole('button', { name: `Actions for ${predictivePolicyName}` }).click();
    await page.getByRole('menuitem', { name }).click();
  };
  await openAction('Edit');
  await page.getByRole('checkbox', { name: 'Scale based on forecast' }).check();
  await page.getByRole('button', { name: 'Update' }).click();
  await flash(page, `Successfully updated scaling policy ${predictivePolicyName}.`);

  await openTab(page, 'Automatic scaling');
  await openAction('Delete');
  const dialog = page.getByRole('dialog', { name: 'Delete scaling policy' });
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await flash(page, `Scaling policy ${predictivePolicyName} was deleted.`);
  await page.getByText('No predictive scaling policies', { exact: true }).waitFor();
}

async function deleteGroup(page) {
  log('Delete the group');
  const group = await rememberGroupInstances();
  const volumeIds = await rootVolumesOf(group.instances.map((instance) => instance.instanceId));
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await flash(page, `Successfully deleted Auto Scaling group ${groupName}.`);
  await page.getByRole('heading', { level: 1, name: /Auto Scaling groups/ }).waitFor();
  await screenshot(page, 'list-after-delete');
  const groups = await autoScaling.send(
    new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [groupName] }),
  );
  if ((groups.AutoScalingGroups ?? []).length > 0) throw new Error('The group still exists');
  if ((await existingVolumes(volumeIds)).length > 0) {
    throw new Error('Delete left the root volumes of the group instances');
  }
}

async function rootVolumesOf(instanceIds) {
  if (instanceIds.length === 0) return [];
  const described = await ec2.send(
    new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: instanceIds }] }),
  );
  const volumeIds = (described.Reservations ?? [])
    .flatMap((reservation) => reservation.Instances ?? [])
    .flatMap((instance) => instance.BlockDeviceMappings ?? [])
    .flatMap((mapping) => (mapping.Ebs?.VolumeId ? [mapping.Ebs.VolumeId] : []));
  return existingVolumes(volumeIds);
}

async function existingVolumes(volumeIds) {
  if (volumeIds.length === 0) return [];
  const volumes = await ec2.send(
    new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: volumeIds }] }),
  );
  return (volumes.Volumes ?? []).map((volume) => volume.VolumeId);
}

async function waitForTerminated(instanceIds) {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const described = await ec2.send(
      new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: instanceIds }] }),
    );
    const instances = (described.Reservations ?? []).flatMap((item) => item.Instances ?? []);
    if (instances.every((instance) => instance.State?.Name === 'terminated')) return;
    await sleep(SETTLE_MS / 3);
  }
}

async function cleanUp() {
  await autoScaling
    .send(new DeleteAutoScalingGroupCommand({ AutoScalingGroupName: groupName, ForceDelete: true }))
    .catch(() => {});
  const instanceIds = [...seenInstanceIds];
  if (instanceIds.length > 0) {
    await ec2.send(new TerminateInstancesCommand({ InstanceIds: instanceIds })).catch(() => {});
    // A volume detached while its instance is still shutting down stays attached
    await waitForTerminated(instanceIds);
    const volumeIds = await rootVolumesOf(instanceIds);
    for (const volumeId of volumeIds) {
      await ec2.send(new DetachVolumeCommand({ VolumeId: volumeId, Force: true })).catch(() => {});
    }
    if (volumeIds.length > 0) await sleep(SETTLE_MS);
    for (const volumeId of volumeIds) {
      await ec2
        .send(new DeleteVolumeCommand({ VolumeId: volumeId }))
        .catch((error) =>
          problems.push(`cleanup: volume ${volumeId} not deleted: ${error.message}`),
        );
    }
  }
  await cloudWatch
    .send(new DeleteAlarmsCommand({ AlarmNames: [alarmName] }))
    .catch((error) => problems.push(`cleanup: alarm not deleted: ${error.message}`));
  if (topicArn) {
    await sns
      .send(new DeleteTopicCommand({ TopicArn: topicArn }))
      .catch((error) => problems.push(`cleanup: topic not deleted: ${error.message}`));
  }
  if (targetGroupArn) {
    await elbv2
      .send(new DeleteTargetGroupCommand({ TargetGroupArn: targetGroupArn }))
      .catch((error) => problems.push(`cleanup: target group not deleted: ${error.message}`));
  }
  if (launchTemplateId) {
    await ec2
      .send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }))
      .catch((error) => problems.push(`cleanup: launch template not deleted: ${error.message}`));
  }
}

async function run() {
  await createFixtures();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await openWizardFromTemplate(page);
    await createGroup(page);
    await showDetail(page);
    await removeMaintenancePolicy(page);
    await scaleOutAndIn(page);
    await createPolicy(page);
    await usePredictivePolicy(page);
    await useGroupFeatures({
      page,
      log,
      groupName,
      topicName,
      alarmName,
      waitForRunningInstances,
      readGroup: rememberGroupInstances,
      flash: (text) => flash(page, text),
      screenshot: (label) => screenshot(page, label),
    });
    await deleteGroup(page);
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
  // A failed run may come from a dev server reload, so those errors are shown with it
  problems.push(...transientProblems);
} finally {
  await cleanUp();
}

if (problems.length > 0) {
  console.error(`[ec2-auto-scaling smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
