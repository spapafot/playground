// Browser smoke test for the settings of an event bus, the EventBridge dashboard and the
// scheduled rules page. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/eventbridge-buses.mjs [screenshot directory]
//
// It creates a bus with a dead-letter queue and logs, sends an event and checks that its record
// reaches the log group.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const busName = `lc-evt-smoke-bus-${suffix}`;
const queueName = `lc-evt-smoke-dlq-${suffix}`;
const queueArn = `arn:aws:sqs:us-east-1:000000000000:${queueName}`;
const ruleName = `lc-evt-smoke-nightly-${suffix}`;
const logGroupName = `/aws/vendedlogs/events/event-bus/${busName}`;
const logGroupPath = `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`;
const LOG_POLL_ATTEMPTS = 40;
const POLL_INTERVAL_MS = 250;

async function waitForIngestRecord(page) {
  for (let attempt = 0; attempt < LOG_POLL_ATTEMPTS; attempt += 1) {
    const response = await api('GET', `${logGroupPath}/events`);
    const { events } = await response.json();
    if (events?.some(({ message }) => message.includes('EVENT_INGEST_SUCCESS'))) return;
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
  throw new Error(`No record of the event reached ${logGroupName}.`);
}

await runSmoke({
  name: 'eventbridge-buses',
  warmUpPaths: [
    '/eventbridge/dashboard',
    '/eventbridge/event-buses',
    '/eventbridge/event-buses/create',
    '/eventbridge/event-buses/default',
    '/eventbridge/event-buses/default/edit',
    '/eventbridge/event-buses/default/permissions',
    '/eventbridge/scheduled-rules',
    '/eventbridge/rules/create',
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) {
    await api('POST', '/sqs/queues', { name: queueName });

    log('Open the dashboard');
    await openPage('/eventbridge/dashboard');
    await page.getByRole('link', { name: /^Event buses: \d+/ }).waitFor();
    await screenshot('dashboard');

    log(`Create event bus ${busName}`);
    await openPage('/eventbridge/event-buses/create');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(busName);
    await page.getByRole('radio', { name: 'Select an Amazon SQS queue as a DLQ' }).check();
    await page.getByRole('combobox', { name: 'Dead-letter queue' }).fill(queueName);
    await page.getByRole('option', { name: new RegExp(`:${queueName}$`) }).click();
    await chooseOption(/Log level/, /^Info$/);
    await page.getByRole('checkbox', { name: 'Include event detail' }).check();
    await screenshot('create-event-bus');
    await page.getByRole('button', { name: 'Create event bus', exact: true }).click();
    await expectText(`Event bus ${busName} was created successfully.`);
    await page.getByRole('link', { name: queueName }).waitFor();
    await page.getByRole('link', { name: logGroupName }).waitFor();
    await screenshot('event-bus-details');

    log('Check that the bus logs an event');
    await api('POST', '/eventbridge/events', {
      entries: [{ eventBusName: busName, source: 'smoke', detailType: 'Test', detail: '{}' }],
    });
    await waitForIngestRecord(page);

    log('Set and remove the resource-based policy');
    await openPage(`/eventbridge/event-buses/${busName}?tab=resource-based-policy`);
    await page.getByRole('button', { name: 'Manage permissions' }).click();
    await page.getByRole('button', { name: 'Load template' }).click();
    await screenshot('manage-permissions');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`The policy of ${busName} was saved.`);
    await expectText('allow_account_to_put_events');
    await screenshot('policy-tab');

    log('Edit and delete the bus');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: /Description/ }).fill('Edited by the smoke test');
    await page.getByRole('radio', { name: 'None', exact: true }).check();
    await chooseOption(/Log level/, /^Off$/);
    await screenshot('edit-event-bus');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`Event bus ${busName} was saved.`);
    await expectText('Edited by the smoke test');
    await openPage('/eventbridge/event-buses');
    await page
      .getByRole('row', { name: new RegExp(busName) })
      .getByRole('radio')
      .check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await expectText(`Event bus ${busName} was deleted.`);

    log('List a scheduled rule');
    await api('POST', '/eventbridge/buses/default/rules', {
      name: ruleName,
      state: 'DISABLED',
      scheduleExpression: 'rate(1 day)',
      targets: [{ arn: queueArn }],
    });
    await openPage('/eventbridge/scheduled-rules');
    await page.getByRole('link', { name: ruleName }).waitFor();
    await screenshot('scheduled-rules');
    await page.getByRole('button', { name: 'Create rule' }).click();
    if (!(await page.getByRole('radio', { name: /^Schedule/ }).isChecked())) {
      throw new Error('Create rule did not open with the schedule type.');
    }
  },
  async cleanUp() {
    await api('DELETE', `/eventbridge/buses/default/rules/${ruleName}`).catch(() => {});
    await api('DELETE', `/eventbridge/buses/${busName}`).catch(() => {});
    await api('DELETE', `/sqs/queues/${queueName}`).catch(() => {});
    await api('DELETE', logGroupPath).catch(() => {});
  },
});
