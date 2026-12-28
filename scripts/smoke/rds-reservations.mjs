// Browser smoke test for the RDS reservations: a capacity reservation (create, modify, cancel) and
// the purchase form of a reserved DB instance with its prices. It buys nothing, because RDS has no
// way to delete a reserved instance. Needs the API, the web dev server and the emulator running.
// The cancelled capacity reservation stays in the list, as in RDS.
// Usage: node scripts/smoke/rds-reservations.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const CAPACITY_PATH = '/rds/capacity-reservations';
const RESERVED_PATH = '/rds/reserved-instances';
const ONE_YEAR_SECONDS = 31_536_000;
const name = `lc-rds-smoke-${uniqueSuffix()}`;

async function findReservation() {
  const { capacityReservations } = await (await api('GET', CAPACITY_PATH)).json();
  return capacityReservations.find((reservation) => reservation.name === name);
}

async function walkCapacity({ page, log, openPage, screenshot, expectText, chooseOption }) {
  log('Create a capacity reservation');
  await openPage(`${CAPACITY_PATH}/create`);
  await page.getByRole('radio', { name: 'PostgreSQL', exact: true }).check();
  await page.getByRole('radio', { name: /^Burstable classes/ }).check();
  await chooseOption(/^DB instance class db\./, /^db\.t3\.micro/);
  await page.getByLabel('DB capacity reservation name').fill(name);
  await page.getByRole('button', { name: /^Availability Zones/ }).click();
  await page.getByRole('option', { name: 'us-east-1a' }).click();
  await page.getByRole('option', { name: 'us-east-1b' }).click();
  await page.keyboard.press('Escape');
  await screenshot('create');
  await page.getByRole('button', { name: 'Create capacity reservation' }).click();
  await expectText(`Successfully created ${name}.`);
  await page.getByRole('heading', { level: 1, name }).waitFor();
  await screenshot('details');

  const act = async (action) => {
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: action, exact: true }).click();
    return page.getByRole('dialog');
  };

  log('Modify it');
  const modify = await act('Modify');
  await modify.getByLabel('Reserved capacity per AZ').fill('3');
  await modify.getByRole('radio', { name: /At a specific time/ }).check();
  await modify.getByLabel('End date and time: date').fill('2099/01/31');
  await modify.getByLabel('End date and time: time').fill('10:00:00');
  await screenshot('modify');
  await modify.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Successfully modified ${name}.`);

  log('Find it in the list and cancel it');
  await openPage(CAPACITY_PATH);
  await page.getByRole('searchbox').fill(name);
  await expectText('1 match');
  await page.getByText('Active', { exact: true }).waitFor();
  await screenshot('list');
  await page.getByRole('radio', { name: `Select ${name}` }).check();
  const cancel = await act('Cancel reservation');
  await screenshot('cancel');
  await cancel.getByRole('button', { name: 'Cancel reservation' }).click();
  await expectText(`Successfully cancelled ${name}.`);
  await expectText('0 matches');
  await page.getByRole('checkbox', { name: /Cancelled\/Expired/ }).check();
  await page.getByText('Cancelled', { exact: true }).waitFor();
}

async function walkPurchase({ page, log, openPage, screenshot, expectText, chooseOption }) {
  log('Show the prices of a reserved DB instance');
  await openPage(`${RESERVED_PATH}/purchase`);
  await chooseOption(/^Engine Type/, /^postgresql$/);
  await chooseOption(/^DB instance class/, 'db.t3.micro');
  await page.getByRole('radio', { name: 'Single-AZ DB instance' }).check();
  await chooseOption(/^Term/, '1 year');
  await chooseOption(/^Offering type/, 'All Upfront');
  await page.getByLabel('Number of DB instances').fill('2');
  const { offerings } = await (
    await api('GET', '/rds/reserved-offerings?product=postgresql')
  ).json();
  const offering = offerings.find(
    (item) =>
      item.instanceClass === 'db.t3.micro' &&
      item.offeringType === 'All Upfront' &&
      !item.multiAZ &&
      item.durationSeconds === ONE_YEAR_SECONDS,
  );
  await screenshot('purchase');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Review and purchase' }).waitFor();
  await expectText(`$${(offering.fixedPrice * 2).toFixed(2)}`);
  // Nobody ticked the acknowledgement, so this buys nothing
  await page.getByRole('button', { name: 'Purchase', exact: true }).click();
  await expectText('Acknowledge the cost to continue.');
  await screenshot('review-purchase');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /Reserved instances/ }).waitFor();
  await screenshot('reserved-instances');
}

await runSmoke({
  name: 'rds-reservations',
  warmUpPaths: [
    CAPACITY_PATH,
    `${CAPACITY_PATH}/create`,
    RESERVED_PATH,
    `${RESERVED_PATH}/purchase`,
  ],
  walk: async (tools) => {
    await walkCapacity(tools);
    await walkPurchase(tools);
  },
  cleanUp: async () => {
    const reservation = await findReservation();
    if (reservation?.state === 'active') {
      await api('POST', `${CAPACITY_PATH}/${reservation.id}/cancel`, {});
    }
  },
});
