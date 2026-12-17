// Browser smoke test for EventBridge Pipes. Needs the API, the web dev server and the emulator
// running. Usage: node scripts/smoke/eventbridge-pipes.mjs [screenshot directory]
//
// It creates a pipe between two queues with a new role, a filter and an input template, and
// checks that only the matching message arrives.
import { api, receiveBodies, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const pipeName = `lc-evt-smoke-pipe-${suffix}`;
const sourceQueue = `lc-evt-smoke-from-${suffix}`;
const targetQueue = `lc-evt-smoke-to-${suffix}`;
const targetQueueArn = `arn:aws:sqs:us-east-1:000000000000:${targetQueue}`;
const roleName = `lc-evt-smoke-pipe-role-${suffix}`;
const logGroupName = `/aws/vendedlogs/pipes/${pipeName}`;
const FILTER = '{"body": {"type": ["order"]}}';
const INPUT_TEMPLATE = '{"order": <$.body.id>}';

await runSmoke({
  name: 'eventbridge-pipes',
  warmUpPaths: [
    '/eventbridge/pipes',
    '/eventbridge/pipes/create',
    '/eventbridge/pipes/lc-evt-missing',
    '/eventbridge/pipes/lc-evt-missing/edit',
    '/sqs/queues/lc-evt-missing',
  ],
  async walk({
    page,
    log,
    openPage,
    screenshot,
    expectText,
    chooseOption,
    setEditorText,
    confirmDeletion,
  }) {
    const goToNextStep = async (heading) => {
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('heading', { name: heading }).first().waitFor();
    };
    await api('POST', '/sqs/queues', { name: sourceQueue });
    await api('POST', '/sqs/queues', { name: targetQueue });

    log(`Create pipe ${pipeName} from the queue page`);
    await openPage(`/sqs/queues/${sourceQueue}?tab=eventbridge-pipes`);
    await screenshot('queue-tab-empty');
    await page.getByRole('button', { name: 'Connect to EventBridge Pipes' }).click();
    await page.getByRole('textbox', { name: 'Pipe name' }).fill(pipeName);
    await page.getByRole('button', { name: 'Additional settings' }).click();
    await page.getByRole('spinbutton', { name: /Batch size/ }).fill('5');
    await screenshot('wizard-1-source');
    await goToNextStep('Event patterns');
    await page.getByRole('button', { name: 'Add filter' }).click();
    await setEditorText(FILTER);
    await screenshot('wizard-2-filtering');
    await goToNextStep('Enrichment');
    await screenshot('wizard-3-enrichment');
    await goToNextStep('Target');
    await chooseOption(/Target service/, /SQS queue/);
    await page.getByRole('combobox', { name: /SQS queue/ }).fill(targetQueue);
    await page.getByRole('option', { name: new RegExp(targetQueueArn) }).click();
    await setEditorText(INPUT_TEMPLATE);
    await screenshot('wizard-4-target');
    await goToNextStep('Permissions');
    await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
    await chooseOption(/Log level/, /^Info$/);
    await screenshot('wizard-5-settings');
    await goToNextStep(/Step 1:/);
    await screenshot('wizard-6-review');
    await page.getByRole('button', { name: 'Create pipe', exact: true }).click();
    await expectText(`Pipe ${pipeName} was created successfully.`);
    await page.getByText('Running', { exact: true }).waitFor();
    await screenshot('pipe-details');
    await page.getByRole('tab', { name: 'Target' }).click();
    await page.getByRole('link', { name: targetQueue }).waitFor();
    await screenshot('pipe-target');

    log('Check that only the matching message goes through');
    for (const body of ['{"type":"note","id":1}', '{"type":"order","id":2}']) {
      await api('POST', `/sqs/queues/${sourceQueue}/messages`, { body });
    }
    const bodies = await receiveBodies(targetQueue);
    if (bodies.length !== 1 || JSON.parse(bodies[0]).order !== 2) {
      throw new Error(`The pipe delivered ${JSON.stringify(bodies)}.`);
    }

    log('Stop, edit and delete the pipe');
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByText('Stopped', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: /Description/ }).fill('Edited by the smoke test');
    for (const heading of ['Event patterns', 'Enrichment', 'Target', 'Permissions', /Step 1:/]) {
      await goToNextStep(heading);
    }
    await page.getByRole('button', { name: 'Save pipe', exact: true }).click();
    await expectText(`Pipe ${pipeName} was saved.`);
    await expectText('Edited by the smoke test');

    await openPage('/eventbridge/pipes');
    await screenshot('pipes');
    await page
      .getByRole('row', { name: new RegExp(pipeName) })
      .getByRole('radio')
      .check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await expectText(`Pipe ${pipeName} was deleted.`);
  },
  async cleanUp() {
    await api('DELETE', `/eventbridge/pipes/${pipeName}`).catch(() => {});
    await api('DELETE', `/sqs/queues/${sourceQueue}`).catch(() => {});
    await api('DELETE', `/sqs/queues/${targetQueue}`).catch(() => {});
    await api('DELETE', `/iam/roles/${roleName}`).catch(() => {});
    await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`).catch(
      () => {},
    );
  },
});
