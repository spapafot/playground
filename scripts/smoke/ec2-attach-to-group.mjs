// Browser smoke test for "Attach to Auto Scaling Group" of an EC2 instance: attaches a running
// instance to an empty group and checks the group and the instance. Needs the API, the web dev
// server and the emulator running. It makes the instance, a launch template and the group
// through Playground's API and removes them.
// Usage: node scripts/smoke/ec2-attach-to-group.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const name = `lc-ec2-attach-${uniqueSuffix()}`;
const AVAILABILITY_ZONE = 'us-east-1a';
const POLL_MS = 500;
const POLL_ATTEMPTS = 40;
const groupPath = `/ec2/auto-scaling-groups/${name}`;
let instanceId = '';
let launchTemplateId = '';

const json = async (method, path, body) => (await api(method, path, body)).json();
const getInstance = async () => (await json('GET', `/ec2/instances/${instanceId}`)).instance;

async function waitUntil(description, check) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting: ${description}`);
}

async function createResources() {
  const { images } = await json('GET', '/ec2/images?scope=public');
  const image = images.find((candidate) => candidate.name?.startsWith('al2023-ami-2023'));
  if (!image) throw new Error('The emulator has no Amazon Linux 2023 AMI.');
  const settings = { imageId: image.imageId, instanceType: 't3.micro' };
  const { launch } = await json('POST', '/ec2/launch', {
    count: 1,
    settings: { ...settings, availabilityZone: AVAILABILITY_ZONE },
  });
  instanceId = launch.instanceIds[0];
  const { launchTemplate } = await json('POST', '/ec2/launch-templates', {
    launchTemplateName: name,
    data: settings,
    tags: [],
  });
  launchTemplateId = launchTemplate.launchTemplateId;
  await waitUntil('the instance runs', async () => (await getInstance()).state === 'running');
  await api('POST', '/ec2/auto-scaling-groups', {
    name,
    launchTemplateId,
    launchTemplateVersion: '$Default',
    subnetIds: [(await getInstance()).subnetId],
    targetGroupArns: [],
    healthCheckType: 'EC2',
    healthCheckGracePeriod: 0,
    minSize: 0,
    maxSize: 1,
    desiredCapacity: 0,
    tags: [],
  });
}

async function walk({ page, log, openPage, screenshot, expectText }) {
  log('Attach the instance to the group');
  await openPage(`/ec2/instances/${instanceId}`);
  await page
    .locator('button[aria-haspopup]')
    .filter({ hasText: /^Actions$/ })
    .first()
    .click();
  await page.getByRole('combobox', { name: 'Filter actions' }).fill('Auto Scaling');
  await page.getByRole('menuitem', { name: 'Attach to Auto Scaling Group' }).click();
  const dialog = page.getByRole('dialog', { name: 'Attach to Auto Scaling Group' });
  await dialog.getByRole('button', { name: /Auto Scaling group/ }).click();
  await page.getByRole('option').filter({ hasText: name }).click();
  await screenshot('attach-to-group');
  await dialog.getByRole('button', { name: 'Attach', exact: true }).click();
  await expectText(`Successfully attached ${instanceId} to Auto Scaling group ${name}`);

  const { autoScalingGroup } = await json('GET', groupPath);
  if (
    autoScalingGroup.desiredCapacity !== 1 ||
    autoScalingGroup.instances[0]?.instanceId !== instanceId
  ) {
    throw new Error(`The group did not take the instance: ${JSON.stringify(autoScalingGroup)}`);
  }
  log('The instance names its group');
  await openPage(`/ec2/instances/${instanceId}`);
  await expectText('Auto Scaling group name');
  await expectText(name);
  await screenshot('instance-in-group');
}

async function cleanUp() {
  await api('DELETE', groupPath);
  if (launchTemplateId) await api('DELETE', `/ec2/launch-templates/${launchTemplateId}`);
  if (instanceId) await api('POST', '/ec2/instances/terminate', { instanceIds: [instanceId] });
}

await createResources();
await runSmoke({
  name: 'ec2-attach-to-group',
  warmUpPaths: [`/ec2/instances/${instanceId}`],
  walk,
  cleanUp,
});
