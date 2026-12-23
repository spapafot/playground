// Browser smoke test for EC2 capacity: On-Demand Capacity Reservations (create, modify, split,
// move, lend, cancel), an instance that runs in one, the search for Capacity Blocks, and a
// Dedicated Host (allocate, modify, release). It buys no block, because a purchase cannot be
// undone. Needs the API, the web dev server and the
// emulator running, and removes everything it made.
// Usage: node scripts/smoke/ec2-capacity.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const RESERVATIONS_PATH = '/ec2/capacity-reservations';
const HOSTS_PATH = '/ec2/dedicated-hosts';
const POLL_MS = 500;
const POLL_ATTEMPTS = 40;
const suffix = uniqueSuffix();
const names = {
  reservation: `lc-ec2-capacity-${suffix}`,
  split: `lc-ec2-capacity-split-${suffix}`,
  launch: `lc-ec2-capacity-launch-${suffix}`,
  instance: `lc-ec2-capacity-instance-${suffix}`,
  host: `lc-ec2-capacity-host-${suffix}`,
};

async function findReservations() {
  const response = await api('GET', RESERVATIONS_PATH);
  const { capacityReservations } = await response.json();
  return capacityReservations.filter((item) => Object.values(names).includes(item.name));
}

async function findHosts() {
  const { dedicatedHosts } = await (await api('GET', HOSTS_PATH)).json();
  return dedicatedHosts.filter((host) => host.name === names.host && host.state === 'available');
}

/** The list of instance types is virtual, so the option exists only after a search. */
async function chooseInstanceType(page, instanceType) {
  await page.getByRole('button', { name: /^Instance type/ }).click();
  await page.getByRole('combobox').last().fill(instanceType);
  await page.getByRole('option', { name: new RegExp(`^${instanceType}`) }).click();
}

async function findInstances() {
  const { instances } = await (await api('GET', '/ec2/instances')).json();
  return instances.filter((item) => item.name === names.instance && item.state !== 'terminated');
}

async function waitForState(instanceId, state) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const { instance } = await (await api('GET', `/ec2/instances/${instanceId}`)).json();
    if (instance.state === state) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting for ${instanceId} to be ${state}`);
}

async function stopInstance(instanceId) {
  await waitForState(instanceId, 'running');
  await api('POST', '/ec2/instances/stop', { instanceIds: [instanceId] });
  await waitForState(instanceId, 'stopped');
}

async function openInstanceAction(page, action) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('combobox', { name: 'Filter actions' }).fill(action);
  await page.getByRole('menuitem', { name: action }).click();
}

/** In the launch form: a new launch-wizard group would be left behind. */
async function chooseDefaultSecurityGroup(page) {
  await page.getByRole('radio', { name: 'Select existing security group' }).check();
  await page
    .getByRole('button', { name: /security groups/ })
    .last()
    .click();
  await page.getByRole('option', { name: /^default/ }).click();
  await page.keyboard.press('Escape');
}

async function launchWithoutKeyPair(page) {
  await page.getByRole('button', { name: 'Launch instance', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Select an existing key pair or create a key pair',
  });
  await dialog.getByRole('radio', { name: 'Proceed without key pair' }).check();
  await dialog.getByRole('button', { name: 'Launch instance' }).click();
}

async function walkReservations({ page, log, openPage, screenshot, expectText, chooseOption }) {
  log('Create Capacity Reservation');
  await openPage(`${RESERVATIONS_PATH}/create`);
  await chooseInstanceType(page, 't3.micro');
  await chooseOption(/^Availability Zone/, /us-east-1a/);
  await page.getByLabel('Total capacity').fill('3');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByRole('textbox', { name: 'Key' }).fill('Name');
  await page.getByRole('textbox', { name: 'Value' }).fill(names.reservation);
  await screenshot('create-reservation');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText(/Successfully created Capacity Reservation cr-/);
  // Cancelled reservations of earlier runs stay listed, so the new one can be on a later page
  await page.getByRole('searchbox').fill(names.reservation);
  await expectText(names.reservation);
  await screenshot('reservations');

  const [{ capacityReservationId: id }] = await findReservations();
  const act = async (action) => {
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: action }).click();
    return page.getByRole('dialog');
  };

  log('Split two instances into a new reservation');
  await page.getByRole('radio', { name: `Select ${id}` }).check();
  const split = await act('Split Capacity Reservation');
  await split.getByLabel('Quantity to split').fill('2');
  await split.getByRole('button', { name: 'Add new tag' }).click();
  await split.getByRole('textbox', { name: 'Key' }).fill('Name');
  await split.getByRole('textbox', { name: 'Value' }).fill(names.split);
  await screenshot('split');
  await split.getByRole('button', { name: 'Split', exact: true }).click();
  await expectText(/Successfully split 2 of/);

  log('Move capacity to the new reservation, then change the source');
  await openPage(`${RESERVATIONS_PATH}/${id}`);
  await expectText('0 of 1 instances');
  const modify = await act('Modify Capacity Reservation');
  await modify.getByLabel('Total capacity').fill('4');
  await modify.getByRole('radio', { name: 'Targeted' }).check();
  await screenshot('modify');
  await modify.getByRole('button', { name: 'Save' }).click();
  await expectText('0 of 4 instances');
  const move = await act('Move capacity');
  await move.getByRole('button', { name: /Destination Capacity Reservation/ }).click();
  await page.getByRole('option', { name: new RegExp(names.split) }).click();
  await move.getByRole('button', { name: 'Move', exact: true }).click();
  await expectText('0 of 3 instances');
  await screenshot('reservation-detail');

  log('Lend one instance to an interruptible reservation and take it back');
  const lend = await act('Manage interruptible capacity');
  await lend.getByLabel('Interruptible instances').fill('1');
  await screenshot('interruptible');
  await lend.getByRole('button', { name: 'Save' }).click();
  await expectText('0 of 2 instances');
  await page.getByText(/^1 in/).waitFor();
  const reclaim = await act('Manage interruptible capacity');
  await reclaim.getByLabel('Interruptible instances').fill('0');
  await reclaim.getByRole('button', { name: 'Save' }).click();
  await expectText('0 of 3 instances');

  log('Cancel the reservation');
  const cancel = await act('Cancel Capacity Reservation');
  await cancel.getByRole('button', { name: 'Cancel Capacity Reservation' }).click();
  await expectText(/Successfully cancelled Capacity Reservation/);
  await page.getByText('Cancelled', { exact: true }).waitFor();
}

/** Launches into a targeted reservation, then lets the stopped instance leave it. */
async function walkInstance({ page, log, openPage, screenshot, expectText }) {
  const reserve = await api('POST', RESERVATIONS_PATH, {
    instanceType: 't3.micro',
    platform: 'Linux/UNIX',
    // Not the first zone, so the launch has to follow its reservation
    availabilityZone: 'us-east-1b',
    tenancy: 'default',
    instanceCount: 1,
    instanceMatchCriteria: 'targeted',
    tags: [{ key: 'Name', value: names.launch }],
  });
  const { capacityReservationId: id } = (await reserve.json()).capacityReservation;

  log('Launch an instance into a Capacity Reservation');
  await openPage('/ec2/instances/launch');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(names.instance);
  await chooseDefaultSecurityGroup(page);
  await page.getByText('Advanced details', { exact: true }).click();
  await page.getByRole('button', { name: /^Capacity reservation/ }).click();
  await page.getByRole('option', { name: /^Specify Capacity Reservation/ }).click();
  await page.getByRole('button', { name: /^Capacity Reservation ID/ }).click();
  await page.getByRole('option', { name: new RegExp(names.launch) }).click();
  await page.getByRole('radiogroup', { name: 'Purchasing option' }).scrollIntoViewIfNeeded();
  await screenshot('launch-reservation');
  await launchWithoutKeyPair(page);
  await expectText(/Successfully initiated launch/);
  await openPage(`${RESERVATIONS_PATH}/${id}`);
  await expectText('1 of 1 instances');
  await page.getByRole('link', { name: /^i-/ }).click();

  log('Stop it and change its Capacity Reservation settings');
  await page.getByRole('heading', { level: 1, name: /Instance summary/ }).waitFor();
  const instanceId = page.url().split('/').pop();
  await stopInstance(instanceId);
  await openPage(`/ec2/instances/${instanceId}`);
  await openInstanceAction(page, 'Modify Capacity Reservation settings');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'None' }).waitFor();
  await screenshot('instance-reservation-settings');
  await dialog.getByRole('radio', { name: 'None' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectText(/Successfully modified the Capacity Reservation settings/);
  await openPage(`${RESERVATIONS_PATH}/${id}`);
  await expectText('0 of 1 instances');
}

async function walkCapacityBlocks({ page, log, openPage, screenshot }) {
  log('Find Capacity Blocks');
  await openPage(`${RESERVATIONS_PATH}/purchase-capacity-block`);
  await chooseInstanceType(page, 'p5.48xlarge');
  await page.getByRole('button', { name: 'Find Capacity Blocks' }).click();
  await page
    .getByRole('radio', { name: /us-east-1a/ })
    .first()
    .check();
  await screenshot('capacity-blocks');
  await page.getByRole('button', { name: 'Purchase Capacity Block', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByText(/You cannot change or cancel/)
    .waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
}

async function walkHosts({ page, log, openPage, screenshot, expectText, chooseOption }) {
  log('Allocate a Dedicated Host');
  await openPage(`${HOSTS_PATH}/allocate`);
  await page.getByLabel('Name tag').fill(names.host);
  await page.getByRole('button', { name: /^Instance family/ }).click();
  await page.getByRole('combobox').last().fill('t3');
  await page.getByRole('option', { name: 't3', exact: true }).click();
  await chooseInstanceType(page, 't3.micro');
  await chooseOption(/^Availability Zone/, /us-east-1b/);
  await screenshot('allocate-host');
  await page.getByRole('button', { name: 'Allocate', exact: true }).click();
  await expectText(/Successfully allocated Dedicated Host h-/);
  await page.getByRole('searchbox').fill(names.host);
  await expectText(names.host);
  await screenshot('hosts');

  log('Let the host take every type of its family');
  const [{ hostId }] = await findHosts();
  await openPage(`${HOSTS_PATH}/${hostId}`);
  await expectText('t3.micro');
  const act = async (action) => {
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: action }).click();
    return page.getByRole('dialog');
  };
  const modify = await act('Modify host');
  await modify.getByRole('checkbox').first().check();
  await modify.getByRole('checkbox').last().check();
  await screenshot('modify-host');
  await modify.getByRole('button', { name: 'Save' }).click();
  await expectText('Every type of the instance family');
  await page.getByRole('rowheader', { name: 't3.large', exact: true }).waitFor();
  await screenshot('host-detail');

  log('Launch an instance onto the host, then tie the stopped instance to it');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Launch instance(s) onto host' }).click();
  await page.getByRole('button', { name: /^Tenancy host ID/ }).waitFor();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(names.instance);
  await chooseInstanceType(page, 't3.micro');
  await chooseDefaultSecurityGroup(page);
  await page.getByRole('button', { name: /^Tenancy host ID/ }).scrollIntoViewIfNeeded();
  await screenshot('launch-host');
  await launchWithoutKeyPair(page);
  await expectText(/Successfully initiated launch/);
  await openPage(`${HOSTS_PATH}/${hostId}`);
  const instanceLink = page.getByRole('link', { name: /^i-/ });
  const instanceId = await instanceLink.innerText();
  await stopInstance(instanceId);
  await openPage(`/ec2/instances/${instanceId}`);
  await page.getByRole('link', { name: hostId }).waitFor();
  await openInstanceAction(page, 'Modify instance placement');
  const placement = page.getByRole('dialog');
  await placement.getByRole('button', { name: /^Affinity/ }).click();
  await page.getByRole('option', { name: /^Host/ }).click();
  await screenshot('placement-host');
  await placement.getByRole('button', { name: 'Save' }).click();
  await expectText(/Successfully modified the placement/);
  await openPage(`${HOSTS_PATH}/${hostId}`);
  await expectText('No instance runs on this host.');

  log('Release the host');
  const release = await act('Release host');
  await release.getByRole('button', { name: 'Release', exact: true }).click();
  await expectText(/Successfully released Dedicated Host/);
  await page.getByText('Released', { exact: true }).waitFor();
}

await runSmoke({
  name: 'ec2-capacity',
  warmUpPaths: [RESERVATIONS_PATH, `${RESERVATIONS_PATH}/create`, HOSTS_PATH],
  walk: async (tools) => {
    await walkReservations(tools);
    await walkInstance(tools);
    await walkCapacityBlocks(tools);
    await walkHosts(tools);
  },
  cleanUp: async () => {
    const instanceIds = (await findInstances()).map((instance) => instance.instanceId);
    if (instanceIds.length > 0) await api('POST', '/ec2/instances/terminate', { instanceIds });
    // A host is released only once its instances are gone
    for (const instanceId of instanceIds) await waitForState(instanceId, 'terminated');
    for (const { hostId } of await findHosts()) await api('DELETE', `${HOSTS_PATH}/${hostId}`);
    for (const { capacityReservationId, state } of await findReservations()) {
      if (state === 'active') {
        await api('POST', `${RESERVATIONS_PATH}/${capacityReservationId}/cancel`, {});
      }
    }
  },
});
