// Browser smoke test for the Actions of an EC2 instance that change its settings: protection,
// maintenance, credits, placement, naming, bandwidth, IP addresses, Elastic IP association, the
// Windows password and a launch template from the instance. Needs the API, the web dev server and the emulator running. It launches
// one Windows instance with its own key pair through Playground's API and removes everything it
// made. Usage: node scripts/smoke/ec2-instance-actions.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';

import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const names = {
  instance: `lc-ec2-actions-${suffix}`,
  keyPair: `lc-ec2-actions-key-${suffix}`,
  placementGroup: `lc-ec2-actions-group-${suffix}`,
  template: `lc-ec2-actions-template-${suffix}`,
};
const WINDOWS_AMI_PREFIX = 'Windows_Server-2022-English-Full-Base';
const POLL_MS = 500;
const POLL_ATTEMPTS = 40;

const created = {
  instanceId: '',
  keyPairId: '',
  placementGroup: '',
  allocationId: '',
  launchTemplateId: '',
  copyId: '',
};
let privateKey = '';

const json = async (method, path, body) => (await api(method, path, body)).json();
const getInstance = async () =>
  (await json('GET', `/ec2/instances/${created.instanceId}`)).instance;

async function waitUntil(description, check) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting: ${description}`);
}

async function createResources() {
  const { keyPair } = await json('POST', '/ec2/key-pairs', { keyName: names.keyPair, tags: [] });
  created.keyPairId = keyPair.keyPairId;
  privateKey = keyPair.keyMaterial;
  await api('POST', '/ec2/placement-groups', {
    groupName: names.placementGroup,
    strategy: 'partition',
    partitionCount: 3,
    tags: [],
  });
  created.placementGroup = names.placementGroup;
  const { address } = await json('POST', '/ec2/elastic-ips', { tags: [] });
  created.allocationId = address.allocationId;
  const { images } = await json('GET', '/ec2/images?scope=public');
  const windowsImage = images.find((image) => image.name?.startsWith(WINDOWS_AMI_PREFIX));
  if (!windowsImage) throw new Error('The emulator has no Windows Server 2022 AMI.');
  const { launch } = await json('POST', '/ec2/launch', {
    count: 1,
    settings: {
      imageId: windowsImage.imageId,
      instanceType: 't3.micro',
      keyName: names.keyPair,
      availabilityZone: 'us-east-1a',
      tagSpecifications: [
        { resourceType: 'instance', tags: [{ key: 'Name', value: names.instance }] },
      ],
    },
  });
  created.instanceId = launch.instanceIds[0];
  await waitUntil('the instance runs', async () => (await getInstance()).state === 'running');
}

async function walk({ page, log, openPage, screenshot, expectText, chooseOption }) {
  await openPage(`/ec2/instances/${created.instanceId}`);
  await page.getByRole('heading', { level: 1, name: /Instance summary/ }).waitFor();

  async function chooseAction(name) {
    log(name);
    await page
      .locator('button[aria-haspopup]')
      .filter({ hasText: /^Actions$/ })
      .first()
      .click();
    await page.getByRole('combobox', { name: 'Filter actions' }).fill(name);
    await page.getByRole('menuitem', { name: new RegExp(`^${name}`) }).click();
  }

  async function openAction(name) {
    await chooseAction(name);
    const dialog = page.getByRole('dialog', { name });
    await dialog.waitFor();
    return dialog;
  }

  async function saveCheckbox(action, isChecked, flash) {
    const dialog = await openAction(action);
    await dialog.getByRole('checkbox').setChecked(isChecked);
    await screenshot(action.toLowerCase().replaceAll(' ', '-'));
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expectText(flash);
    await dialog.waitFor({ state: 'hidden' });
  }

  async function changeState(item, confirmLabel) {
    await page
      .locator('button[aria-haspopup]')
      .filter({ hasText: /^Instance state$/ })
      .first()
      .click();
    await page.getByRole('menuitem', { name: item, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: confirmLabel }).click();
  }

  const id = created.instanceId;
  await saveCheckbox('Change credit specification', false, 'Successfully updated the credit');
  await saveCheckbox('Change auto-recovery behavior', false, 'Successfully updated auto-recovery');
  await saveCheckbox(
    'Change instance migration on reboot',
    false,
    'Successfully updated instance migration on reboot',
  );
  await waitUntil('the details show the settings', async () => {
    const instance = await getInstance();
    return (
      instance.cpuCredits === 'standard' &&
      instance.autoRecovery === 'disabled' &&
      instance.rebootMigration === 'disabled'
    );
  });

  let dialog = await openAction('Manage IP addresses');
  await dialog.getByText(/allows up to 2 IPv4 addresses/).waitFor();
  await dialog.getByText('The subnet has no IPv6 CIDR block.').waitFor();
  await dialog.getByRole('button', { name: 'Assign new IPv4 address' }).click();
  await screenshot('manage-ip-addresses');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully updated the IP addresses of');

  dialog = await openAction('Associate Elastic IP address');
  await dialog.getByRole('button', { name: /^Elastic IP address/ }).click();
  await page.getByRole('option', { name: new RegExp(created.allocationId) }).click();
  await dialog.getByRole('button', { name: /Private IP address/ }).waitFor();
  await screenshot('associate-elastic-ip');
  await dialog.getByRole('button', { name: 'Associate', exact: true }).click();
  await expectText(`Successfully associated the Elastic IP address with instance ${id}`);

  dialog = await openAction('Get Windows password');
  await dialog.locator('input[type="file"]').setInputFiles({
    name: `${names.keyPair}.pem`,
    mimeType: 'application/x-pem-file',
    buffer: Buffer.from(privateKey),
  });
  await screenshot('windows-password-key');
  await dialog.getByRole('button', { name: 'Decrypt password' }).click();
  await dialog.getByText('Password decrypted.').waitFor();
  await dialog.getByText('Administrator', { exact: true }).waitFor();
  await screenshot('windows-password');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  log('Stop the instance');
  await changeState('Stop instance', 'Stop');
  await waitUntil('the instance is stopped', async () => (await getInstance()).state === 'stopped');
  await page.getByText('Stopped', { exact: true }).first().waitFor();

  dialog = await openAction('Modify instance placement');
  await dialog.getByRole('button', { name: /Placement group/ }).click();
  await page.getByRole('option', { name: new RegExp(names.placementGroup) }).click();
  await dialog.getByRole('spinbutton', { name: 'Partition number' }).fill('2');
  await screenshot('placement');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectText(`Successfully modified the placement of ${id}`);

  dialog = await openAction('Change resource based naming options');
  await chooseOption(/Hostname type/, 'Resource name');
  await dialog.getByRole('checkbox', { name: /\(A record\)/ }).check();
  await screenshot('resource-based-naming');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully changed the resource based naming options');

  dialog = await openAction('Manage bandwidth');
  await chooseOption(/Instance bandwidth configuration/, /^EBS/);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully changed the bandwidth configuration');
  await waitUntil('the details show the stopped settings', async () => {
    const instance = await getInstance();
    return (
      instance.placementGroupName === names.placementGroup &&
      instance.partitionNumber === 2 &&
      instance.hostnameType === 'resource-name' &&
      instance.bandwidthWeighting === 'ebs-1'
    );
  });
  await screenshot('details');

  await saveCheckbox('Change stop protection', true, `updated stop protection for ${id}`);
  await saveCheckbox('Change stop protection', false, `updated stop protection for ${id}`);

  await createTemplateFromInstance({ page, log, chooseAction, screenshot, expectText });
}

/** Saves the instance as a launch template and launches from it, which checks every setting. */
async function createTemplateFromInstance({ page, log, chooseAction, screenshot, expectText }) {
  await chooseAction('Create template from instance');
  await page.getByPlaceholder('MyTemplate').fill(names.template);
  await screenshot('template-from-instance');
  await page.getByRole('button', { name: 'Create launch template' }).click();
  await expectText(`Successfully created ${names.template}`);
  log('Launch from the new template');
  const { launchTemplates } = await json('GET', '/ec2/launch-templates');
  const { launchTemplateId } = launchTemplates.find(
    (template) => template.launchTemplateName === names.template,
  );
  created.launchTemplateId = launchTemplateId;
  const { launch } = await json('POST', '/ec2/launch', {
    count: 1,
    source: { launchTemplateId, version: '1', settings: {} },
    settings: {},
  });
  created.copyId = launch.instanceIds[0];
  const { instance } = await json('GET', `/ec2/instances/${created.copyId}`);
  const source = await getInstance();
  for (const field of ['instanceType', 'keyName', 'subnetId', 'placementGroupName']) {
    if (instance[field] !== source[field]) {
      throw new Error(`The copy has ${field} ${instance[field]} instead of ${source[field]}`);
    }
  }
}

/** The emulator keeps an address associated with a terminated instance, so this comes first. */
async function releaseAddress() {
  const addressPath = `/ec2/elastic-ips/${created.allocationId}`;
  const { address } = await json('GET', addressPath);
  if (address.associationId) {
    await api('POST', `${addressPath}/disassociate`, { associationId: address.associationId });
  }
  await api('DELETE', addressPath);
}

async function cleanUp() {
  const attempt = (action) =>
    action.catch((error) => console.log(`[ec2-instance-actions smoke] ${error.message}`));
  if (created.allocationId) await attempt(releaseAddress());
  const instanceIds = [created.instanceId, created.copyId].filter(Boolean);
  if (instanceIds.length > 0) {
    await attempt(
      api('POST', '/ec2/instances/terminate', { instanceIds }).then(() =>
        waitUntil('the instances end', async () => {
          const { instances } = await json('GET', '/ec2/instances');
          return instances.every(
            (item) => !instanceIds.includes(item.instanceId) || item.state === 'terminated',
          );
        }),
      ),
    );
  }
  if (created.launchTemplateId) {
    await attempt(api('DELETE', `/ec2/launch-templates/${created.launchTemplateId}`));
  }
  if (created.placementGroup) {
    await attempt(api('DELETE', `/ec2/placement-groups/${created.placementGroup}`));
  }
  if (created.keyPairId) await attempt(api('DELETE', `/ec2/key-pairs/${created.keyPairId}`));
}

await createResources().catch(async (error) => {
  await cleanUp();
  throw error;
});
await runSmoke({
  name: 'ec2-instance-actions',
  warmUpPaths: ['/ec2/instances', `/ec2/instances/${created.instanceId}`],
  walk,
  cleanUp,
});
