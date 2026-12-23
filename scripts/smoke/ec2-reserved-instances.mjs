// Browser smoke test for EC2 Reserved Instances: search the offerings, queue a purchase for a
// later day, tag it and delete it. It makes no purchase that takes effect, because the emulator
// keeps one until its next reset. Needs the API, the web dev server and the emulator running. The
// deleted purchase stays in the list as "Queued-deleted".
// Usage: node scripts/smoke/ec2-reserved-instances.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const LIST_PATH = '/ec2/reserved-instances';
const INSTANCE_TYPE = 't1.micro';
const DAY_MS = 86_400_000;
const DAYS_AHEAD = 40;
const name = `lc-ec2-reserved-${uniqueSuffix()}`;

async function listQueued() {
  const { reservedInstances } = await (await api('GET', LIST_PATH)).json();
  return reservedInstances.filter((item) => item.state === 'queued');
}

const queuedBefore = new Set((await listQueued()).map((item) => item.reservedInstancesId));
const findOwn = async () =>
  (await listQueued()).filter((item) => !queuedBefore.has(item.reservedInstancesId));

async function walk({ page, log, openPage, screenshot, expectText }) {
  log('Search the offerings');
  await openPage(LIST_PATH);
  await page.getByRole('button', { name: 'Purchase Reserved Instances' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Purchase Reserved Instances' });
  await dialog.getByRole('button', { name: /^Instance type/ }).click();
  await page.getByRole('option', { name: INSTANCE_TYPE }).click();
  await dialog.getByRole('button', { name: 'Search', exact: true }).click();
  const addButton = dialog.getByRole('button', {
    name: `Add ${INSTANCE_TYPE}, 1 year, No Upfront, standard`,
  });
  await addButton.waitFor();
  await screenshot('offerings');
  await addButton.click();
  await dialog.getByRole('button', { name: 'View cart' }).click();

  log('Queue the purchase');
  const orderDay = new Date(Date.now() + DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10);
  await dialog.locator('input[aria-label^="Order on"]').fill(orderDay.replaceAll('-', '/'));
  await screenshot('cart');
  await dialog.getByRole('button', { name: 'Order all' }).click();
  await expectText('Successfully ordered 1 Reserved Instance');
  const [{ reservedInstancesId }] = await findOwn();

  log('Tag it');
  await page.getByRole('combobox', { name: /^Filter by attributes/ }).fill(reservedInstancesId);
  await page.keyboard.press('Enter');
  await page.getByRole('checkbox', { name: `Select ${reservedInstancesId}` }).check();
  await expectText('Queued');
  const act = async (action) => {
    await page.getByRole('button', { name: 'Actions', exact: true }).click();
    await page.getByRole('menuitem', { name: action }).click();
    return page.getByRole('dialog');
  };
  const tags = await act('Manage tags');
  await tags.getByRole('button', { name: /^Add/ }).click();
  await tags.getByRole('textbox').first().fill('Name');
  await tags.getByRole('textbox').last().fill(name);
  await tags.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('cell', { name }).waitFor();
  await screenshot('queued');

  log('Delete it');
  const remove = await act('Delete queued Reserved Instances');
  await remove.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText('Successfully deleted 1 queued purchase');
  await page.getByText('Queued-deleted').first().waitFor();
}

await runSmoke({
  name: 'ec2-reserved-instances',
  warmUpPaths: [LIST_PATH],
  walk,
  cleanUp: async () => {
    for (const { reservedInstancesId } of await findOwn()) {
      await api('DELETE', `${LIST_PATH}/${reservedInstancesId}`);
    }
  },
});
