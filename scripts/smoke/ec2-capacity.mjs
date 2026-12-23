// Browser smoke test for EC2 capacity: On-Demand Capacity Reservations (create, modify, split,
// move, cancel) and the search for Capacity Blocks. It buys no block, because a purchase cannot
// be undone. Needs the API, the web dev server and the emulator running, and removes everything
// it made. Usage: node scripts/smoke/ec2-capacity.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const RESERVATIONS_PATH = '/ec2/capacity-reservations';
const suffix = uniqueSuffix();
const names = {
  reservation: `lc-ec2-capacity-${suffix}`,
  split: `lc-ec2-capacity-split-${suffix}`,
};

async function findReservations() {
  const response = await api('GET', RESERVATIONS_PATH);
  const { capacityReservations } = await response.json();
  return capacityReservations.filter((item) => Object.values(names).includes(item.name));
}

/** The list of instance types is virtual, so the option exists only after a search. */
async function chooseInstanceType(page, instanceType) {
  await page.getByRole('button', { name: /^Instance type/ }).click();
  await page.getByRole('combobox').last().fill(instanceType);
  await page.getByRole('option', { name: new RegExp(`^${instanceType}`) }).click();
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

await runSmoke({
  name: 'ec2-capacity',
  warmUpPaths: [RESERVATIONS_PATH, `${RESERVATIONS_PATH}/create`],
  walk: async (tools) => {
    await walkReservations(tools);
    await walkCapacityBlocks(tools);
  },
  cleanUp: async () => {
    for (const { capacityReservationId, state } of await findReservations()) {
      if (state === 'active') {
        await api('POST', `${RESERVATIONS_PATH}/${capacityReservationId}/cancel`, {});
      }
    }
  },
});
