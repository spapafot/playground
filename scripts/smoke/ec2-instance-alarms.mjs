// Browser smoke test for the CloudWatch alarms of an EC2 instance: creates an alarm with a new
// SNS topic that stops the instance, waits until the emulator stopped it, edits the alarm, adds
// graphs to a new dashboard and checks the Status and alarms tab and the EC2 Dashboard. Needs the
// API, the web dev server and the emulator running. It launches one instance through Playground's
// API and removes everything it made.
// Usage: node scripts/smoke/ec2-instance-alarms.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const names = {
  instance: `lc-ec2-alarms-${suffix}`,
  alarm: `lc-ec2-alarms-idle-${suffix}`,
  topic: `lc-ec2-alarms-topic-${suffix}`,
  dashboard: `lc-ec2-alarms-dashboard-${suffix}`,
};
const POLL_MS = 1000;
// The emulator runs an alarm's EC2 action on the next whole minute
const POLL_ATTEMPTS = 150;
let instanceId = '';

const json = async (method, path, body) => (await api(method, path, body)).json();
const getInstance = async () => (await json('GET', `/ec2/instances/${instanceId}`)).instance;
const alarmPath = `/cloudwatch/alarms/${encodeURIComponent(names.alarm)}`;

async function waitUntil(description, check) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting: ${description}`);
}

async function launchInstance() {
  const { images } = await json('GET', '/ec2/images?scope=public');
  const image = images.find((candidate) => candidate.name?.startsWith('al2023-ami-2023'));
  if (!image) throw new Error('The emulator has no Amazon Linux 2023 AMI.');
  const { launch } = await json('POST', '/ec2/launch', {
    count: 1,
    settings: {
      imageId: image.imageId,
      instanceType: 't3.micro',
      availabilityZone: 'us-east-1a',
      tagSpecifications: [
        { resourceType: 'instance', tags: [{ key: 'Name', value: names.instance }] },
      ],
    },
  });
  instanceId = launch.instanceIds[0];
  await waitUntil('the instance runs', async () => (await getInstance()).state === 'running');
}

async function walk({ page, log, openPage, screenshot, expectText, chooseOption }) {
  log('Create an alarm that stops the instance and notifies a new topic');
  await openPage(`/ec2/instances/${instanceId}`);
  await page
    .locator('button[aria-haspopup]')
    .filter({ hasText: /^Actions$/ })
    .first()
    .click();
  await page.getByRole('combobox', { name: 'Filter actions' }).fill('Manage CloudWatch');
  await page.getByRole('menuitem', { name: 'Manage CloudWatch alarms' }).click();
  await page.getByRole('heading', { level: 1, name: /Manage CloudWatch alarms/ }).waitFor();
  await page.getByLabel('Alarm notification').check();
  await chooseOption(/^SNS topic/, 'Create a new topic');
  await page.getByLabel('Topic name').fill(names.topic);
  await page.getByLabel('Alarm action').check();
  await chooseOption(/^Action/, 'Stop');
  await chooseOption(/^Alarm when/, '<=');
  await chooseOption(/^Period/, '1 minute');
  await page.getByLabel('Alarm name').fill(names.alarm);
  await screenshot('create-alarm');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText(`Successfully created alarm ${names.alarm}`);

  log('The emulator stops the instance');
  await waitUntil('the alarm stops the instance', async () => {
    return (await getInstance()).state === 'stopped';
  });
  const { items } = await json('GET', `${alarmPath}/history`);
  for (const service of ['automate', 'sns']) {
    const ran = items.some((item) =>
      item.summary.startsWith(`Successfully executed action arn:aws:${service}`),
    );
    if (!ran) throw new Error(`The alarm did not run its ${service} action.`);
  }

  log('EC2 Dashboard');
  // Right after the stop: the metric ends with the instance, and the alarm soon leaves ALARM
  await openPage('/ec2/dashboard');
  await page.getByRole('heading', { name: 'Instance alarms' }).waitFor();
  await page.getByRole('link', { name: instanceId }).waitFor();
  await screenshot('ec2-dashboard');

  log('Status and alarms tab');
  await openPage(`/ec2/instances/${instanceId}`);
  await page.getByRole('tab', { name: 'Status and alarms' }).click();
  await page.getByRole('link', { name: names.alarm }).waitFor();
  await screenshot('status-and-alarms');

  log('Edit the alarm');
  await page.getByRole('link', { name: 'Manage CloudWatch alarms' }).click();
  await page.getByRole('radio', { name: /^Edit an alarm/ }).check();
  await chooseOption(/^Search for alarm/, names.alarm);
  await page.getByLabel('Alarm action').uncheck();
  await page.getByRole('textbox', { name: 'Percent' }).fill('75');
  await screenshot('edit-alarm');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expectText(`Successfully updated alarm ${names.alarm}`);
  const { alarm } = await json('GET', alarmPath);
  if (alarm.threshold !== 75 || alarm.alarmActions.length !== 1) {
    throw new Error(`The alarm was not updated: ${JSON.stringify(alarm)}`);
  }

  log('Add the graphs to a dashboard');
  await page.getByRole('tab', { name: 'Monitoring' }).click();
  await page.getByRole('button', { name: 'Add to dashboard' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to dashboard' });
  await dialog.getByLabel('Dashboard name').fill(names.dashboard);
  await screenshot('add-to-dashboard');
  await dialog.getByRole('button', { name: 'Add to dashboard' }).click();
  await expectText('Successfully added 13 graphs to dashboard');
  await page.getByRole('link', { name: names.dashboard }).click();
  await expectText(`CPU utilization (%) - ${instanceId}`);
  await screenshot('dashboard-with-graphs');
}

async function cleanUp() {
  await api('DELETE', alarmPath);
  await api('DELETE', `/cloudwatch/dashboards/${names.dashboard}`);
  const topicArn = `arn:aws:sns:us-east-1:000000000000:${names.topic}`;
  await api('DELETE', `/sns/topics/${encodeURIComponent(topicArn)}`);
  if (instanceId) await api('POST', '/ec2/instances/terminate', { instanceIds: [instanceId] });
}

await launchInstance();
await runSmoke({
  name: 'ec2-instance-alarms',
  warmUpPaths: [
    '/ec2/dashboard',
    `/ec2/instances/${instanceId}`,
    `/ec2/instances/${instanceId}/alarms`,
    '/cloudwatch/dashboards',
  ],
  walk,
  cleanUp,
});
