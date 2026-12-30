// Browser smoke test for Kinesis: a data stream made with the shard estimator, its records in the
// data viewer, a consumer with enhanced fan-out, a sharing policy, every edit page, the graphs and
// the deletion. Uses the installed Microsoft Edge.
// Needs the emulator, the API and the web dev server running.
// Usage: node scripts/smoke/kinesis.mjs [screenshot-dir]
// Env: PLAYGROUND_WEB_URL, PLAYGROUND_API_URL, and EMULATOR_DIR and EMULATOR_ENDPOINT for the
// records, which an application would write.
import { Buffer } from 'node:buffer';
import { PutRecordsCommand } from '@aws-sdk/client-kinesis';

import { expectTitle } from './lib/expect-title.mjs';
import { createKinesisClient } from './lib/kinesis-client.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const LIST = '/kinesis/data-streams';
const SHARD = 'shardId-000000000000';

const suffix = uniqueSuffix();
const streamName = `pg-kin-${suffix}`;
const streamPath = `${LIST}/details/${streamName}`;

async function putRecords(...values) {
  await createKinesisClient().send(
    new PutRecordsCommand({
      StreamName: streamName,
      Records: values.map((value) => ({
        PartitionKey: 'visitor-1',
        Data: Buffer.from(JSON.stringify(value)),
      })),
    }),
  );
}

async function createStream({ page, log, openPage, screenshot, expectText }) {
  await openPage(LIST);
  await expectText('Data streams');
  await screenshot('list');
  await page.getByRole('link', { name: 'Create data stream' }).first().click();
  await page.getByRole('textbox', { name: 'Data stream name' }).fill(streamName);
  await page.getByRole('radio', { name: /^Provisioned/ }).click();
  await page.getByRole('button', { name: 'Shard estimator' }).click();
  const estimator = page.getByRole('dialog', { name: /Shard estimator/ });
  await estimator.getByRole('spinbutton', { name: 'Average record size (in KiB)' }).fill('100');
  await screenshot('shard-estimator');
  await estimator.getByRole('button', { name: 'Use this shard count' }).click();
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByRole('textbox', { name: 'Key' }).fill('team');
  await page.getByRole('textbox', { name: /^Value/ }).fill('web');
  await screenshot('create');
  await page.getByRole('button', { name: 'Create data stream', exact: true }).click();
  await page.getByRole('heading', { name: streamName, exact: true }).waitFor();
  await expectTitle(page, streamName);
  await page.getByText('Active', { exact: true }).waitFor();
  log('data stream created');
}

/** A link wider than its cell scrolls the cell when it gets the focus back from the dialog. */
async function checkLongRecord(page) {
  const link = page.getByRole('link', { name: /^Open the data/ }).filter({ hasText: '/search' });
  await link.click();
  const dialog = page.getByRole('dialog', { name: 'Record data' });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('td a:focus').waitFor();
  const scrolled = await link.evaluate((element) => {
    const cell = element.closest('td');
    return Math.max(...[cell, ...cell.querySelectorAll('*')].map((part) => part.scrollLeft));
  });
  if (scrolled > 0) throw new Error(`The data cell is scrolled by ${scrolled} px`);
}

async function readRecords({ page, log, openPage, screenshot, expectText, chooseOption }) {
  await putRecords(
    { page: '/shop', seconds: 12 },
    { page: '/basket', seconds: 3 },
    { page: '/search', words: 'red shoes '.repeat(20) },
  );
  await openPage(`${streamPath}/data-viewer`);
  await chooseOption(/^Shard/, SHARD);
  await chooseOption(/^Starting position/, 'Trim horizon');
  await page.getByRole('button', { name: 'Get records' }).click();
  await expectText('{"page":"/shop","seconds":12}');
  await expectText('Records (3)');
  await checkLongRecord(page);
  await screenshot('records');

  await putRecords({ page: '/thanks', seconds: 1 });
  await page.getByRole('button', { name: 'Next records' }).click();
  await page.getByText('{"page":"/thanks","seconds":1}').click();
  const dialog = page.getByRole('dialog', { name: 'Record data' });
  await dialog.getByRole('button', { name: 'JSON' }).click();
  await screenshot('record');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Next records' }).click();
  await expectText(/^No new records at/);
  log('records read');
}

async function configureConsumer({ page, log, openPage, screenshot, expectText }) {
  await openPage(streamPath);
  await page.getByRole('button', { name: 'Configure enhanced fan-out' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Configure enhanced fan-out' });
  await dialog.getByRole('textbox', { name: 'Consumer name' }).fill('reports');
  await dialog.getByRole('button', { name: 'Register consumer' }).click();
  await page.getByRole('radio', { name: 'Select reports' }).click();
  await page.getByRole('row', { name: /reports.*Active/ }).waitFor();
  await screenshot('consumers');
  await page.getByRole('link', { name: 'Create sharing policy' }).click();
  await page.getByRole('heading', { name: 'Create consumer sharing policy' }).waitFor();
  await page.locator('.ace_editor').waitFor();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText('The sharing policy of reports was saved.');
  await page.getByRole('row', { name: /reports.*Yes/ }).waitFor();
  await page.getByRole('radio', { name: 'Select reports' }).click();
  await page.getByRole('button', { name: 'Deregister consumer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deregister' }).click();
  await expectText('No consumers');
  log('consumer registered, shared and deregistered');
}

async function shareStream({ page, log, openPage, screenshot, expectText }) {
  await openPage(`${streamPath}/sharing`);
  await page.getByRole('link', { name: 'Create policy' }).first().click();
  await page.locator('.ace_editor').waitFor();
  await screenshot('sharing-policy-editor');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText('kinesis:GetRecords');
  await screenshot('sharing-policy');
  await page.getByRole('button', { name: 'Delete policy' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expectText('No policies');
  log('sharing policy created and deleted');
}

/** Opens the page of a setting, changes it and waits until the stream takes the next change. */
async function edit({ page, screenshot, openPage, expectText }, link, label, change) {
  await openPage(`${streamPath}/configuration`);
  await page.getByText('Active', { exact: true }).waitFor();
  await page
    .getByRole('link', { name: link })
    .and(page.locator(`[href*="${label.path}"]`))
    .click();
  // The page before has fields and links of the same names
  await page.getByRole('button', { name: 'Save changes' }).waitFor();
  await change();
  await screenshot(label.path);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(label.saved);
  await page.getByText('Active', { exact: true }).waitFor();
}

async function changeSettings(tools) {
  const { page, log, expectText, screenshot, chooseOption } = tools;
  const saved = (setting) => `The ${setting} of ${streamName} was saved.`;
  await edit(
    tools,
    'Edit provisioned shards',
    { path: 'edit-provisioned-shards', saved: saved('number of shards') },
    () => page.getByRole('spinbutton', { name: 'Provisioned shards' }).fill('2'),
  );
  await expectText('2,000 records/second');
  await edit(
    tools,
    'Edit',
    { path: 'edit-maximum-record-size', saved: saved('maximum record size') },
    () => page.getByRole('spinbutton', { name: 'Maximum record size' }).fill('2048'),
  );
  await expectText('2048 KiB');
  await edit(
    tools,
    'Edit',
    { path: 'edit-data-retention-period', saved: saved('data retention period') },
    async () => {
      await page.getByRole('radio', { name: /^Custom retention period/ }).click();
      await page.getByRole('spinbutton', { name: 'Custom retention period' }).fill('3');
    },
  );
  await expectText('72 hours (3 days)');
  await edit(tools, 'Edit', { path: 'edit-encryption', saved: saved('encryption') }, () =>
    page.getByRole('checkbox', { name: /Enable server-side encryption/ }).click(),
  );
  await expectText('alias/aws/kinesis');
  await edit(
    tools,
    'Edit',
    { path: 'edit-enhanced-metrics', saved: saved('enhanced (shard-level) metrics') },
    async () => {
      await chooseOption(/Enhanced \(shard-level\) metrics/, 'OutgoingBytes');
      await page.keyboard.press('Escape');
    },
  );
  await expectText('OutgoingBytes');
  await edit(
    tools,
    'Edit capacity mode',
    { path: 'edit-capacity-mode', saved: saved('capacity mode') },
    () => page.getByRole('radio', { name: /^On-demand/ }).click(),
  );
  await expectText('On-demand');
  await edit(
    tools,
    'Edit',
    {
      path: 'edit-record-distribution-strategy',
      saved: saved('record distribution strategy'),
    },
    () => page.getByRole('radio', { name: /^Auto/ }).click(),
  );
  await expectText('Auto');
  await edit(
    tools,
    'Manage tags',
    { path: 'manage-tags', saved: `The tags of ${streamName} were saved.` },
    () => page.getByRole('textbox', { name: /^Value/ }).fill('data'),
  );
  await page.getByRole('row', { name: 'team data' }).waitFor();
  await screenshot('configuration');
  log('every setting changed');
}

async function checkMonitoring({ page, log, openPage, screenshot }) {
  await openPage(`${streamPath}/monitoring`);
  await page.getByRole('region', { name: 'Incoming data - sum (Count)' }).waitFor();
  await screenshot('monitoring');
  log('graphs shown');
}

async function deleteStream({ page, log, openPage, screenshot, confirmDeletion, expectText }) {
  await openPage(LIST);
  await page.getByRole('radio', { name: `Select ${streamName}` }).click();
  await page.getByRole('button', { name: 'Actions' }).click();
  await screenshot('actions');
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await confirmDeletion();
  await expectText(`Data stream ${streamName} was deleted.`);
  await page.getByRole('radio', { name: `Select ${streamName}` }).waitFor({ state: 'hidden' });
  log('data stream deleted');
}

async function walk(tools) {
  await createStream(tools);
  await readRecords(tools);
  await configureConsumer(tools);
  await shareStream(tools);
  await changeSettings(tools);
  await checkMonitoring(tools);
  await deleteStream(tools);
}

await runSmoke({
  name: 'kinesis',
  warmUpPaths: [LIST, `${LIST}/create`],
  walk,
  cleanUp: async () => {
    await api('DELETE', `/kinesis/streams/${streamName}`);
  },
});
