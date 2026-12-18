// Browser smoke test for EventBridge Scheduler. Needs the API, the web dev server and the
// emulator running. Usage: node scripts/smoke/eventbridge-scheduler.mjs [screenshot directory]
//
// It creates a schedule group and a schedule with a new role, and checks that the schedule
// delivers its message to a queue.
import { api, receiveBodies, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const groupName = `lc-evt-smoke-group-${suffix}`;
const scheduleName = `lc-evt-smoke-${suffix}`;
const queueName = `lc-evt-smoke-queue-${suffix}`;
const roleName = `lc-evt-smoke-role-${suffix}`;
const queueArn = `arn:aws:sqs:us-east-1:000000000000:${queueName}`;

await runSmoke({
  name: 'eventbridge-scheduler',
  warmUpPaths: [
    '/eventbridge/schedules',
    '/eventbridge/schedules/create',
    '/eventbridge/schedules/default/lc-evt-missing',
    '/eventbridge/schedules/default/lc-evt-missing/edit',
    '/eventbridge/schedule-groups',
    '/eventbridge/schedule-groups/create',
    '/eventbridge/schedule-groups/default',
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) {
    await api('POST', '/sqs/queues', { name: queueName });

    log(`Create schedule group ${groupName}`);
    await openPage('/eventbridge/schedule-groups');
    await screenshot('schedule-groups');
    await page.getByRole('button', { name: 'Create schedule group' }).click();
    await page.getByRole('textbox', { name: 'Schedule group name' }).fill(groupName);
    await page.getByRole('button', { name: 'Create schedule group' }).click();
    await expectText(`Schedule group ${groupName} was created successfully.`);
    await screenshot('schedule-group');

    log(`Create schedule ${scheduleName}`);
    await page.getByRole('button', { name: 'Create schedule' }).first().click();
    await page.getByRole('textbox', { name: 'Schedule name' }).fill(scheduleName);
    await page.getByRole('radio', { name: /Rate-based schedule/ }).check();
    await page.getByRole('spinbutton', { name: /Rate/ }).fill('1');
    await chooseOption(/Flexible time window/, 'Off');
    await screenshot('wizard-1-schedule');
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    await chooseOption(/Target API/, /SQS queue/);
    await page.getByRole('combobox', { name: /SQS queue/ }).fill(queueName);
    await page.getByRole('option', { name: new RegExp(queueArn) }).click();
    await page.getByRole('textbox', { name: /Message body/ }).fill('hello from the schedule');
    await screenshot('wizard-2-target');
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
    await page.getByRole('radio', { name: 'Select an Amazon SQS queue as a DLQ' }).check();
    await page.getByRole('combobox', { name: /Dead-letter queue/ }).fill(queueArn);
    await page.keyboard.press('Tab');
    await screenshot('wizard-3-settings');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('rate(1 minute)').waitFor();
    await screenshot('wizard-4-review');
    await page.getByRole('button', { name: 'Create schedule', exact: true }).click();
    await expectText(`Schedule ${scheduleName} was created successfully.`);
    await screenshot('schedule-details');
    await page.getByRole('tab', { name: 'Target' }).click();
    await page.getByRole('link', { name: queueName }).waitFor();
    await screenshot('schedule-target');

    log('Check that the schedule delivers (up to a minute)');
    const bodies = await receiveBodies(queueName, 15);
    if (!bodies.includes('hello from the schedule')) {
      throw new Error(`The schedule delivered ${JSON.stringify(bodies)}.`);
    }

    log('Disable, edit and delete the schedule');
    await page.getByRole('button', { name: 'Disable', exact: true }).click();
    await expectText(`Schedule ${scheduleName} was disabled.`);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: /Description/ }).fill('Edited by the smoke test');
    for (const heading of ['Target detail', 'Permissions', /Step 1:/]) {
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('heading', { name: heading }).first().waitFor();
    }
    await page.getByRole('button', { name: 'Save schedule', exact: true }).click();
    await expectText(`Schedule ${scheduleName} was saved.`);
    await expectText('Edited by the smoke test');

    await openPage('/eventbridge/schedules');
    await screenshot('schedules');
    await page
      .getByRole('row', { name: new RegExp(scheduleName) })
      .getByRole('radio')
      .check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await expectText(`Schedule ${scheduleName} was deleted.`);
  },
  async cleanUp() {
    await api('DELETE', `/eventbridge/schedule-groups/${groupName}`).catch(() => {});
    await api('DELETE', `/sqs/queues/${queueName}`).catch(() => {});
    await api('DELETE', `/iam/roles/${roleName}`).catch(() => {});
  },
});
