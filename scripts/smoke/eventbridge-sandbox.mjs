// Browser smoke test for the EventBridge Sandbox and the pattern form of the rule wizard: AWS
// sample events, the pattern form, Test pattern and the input transformer, then a rule made with
// the form. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/eventbridge-sandbox.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const ruleName = `lc-evt-smoke-form-${suffix}`;
const queueName = `lc-evt-smoke-form-${suffix}`;

await runSmoke({
  name: 'eventbridge-sandbox',
  warmUpPaths: ['/eventbridge/sandbox', '/eventbridge/rules/create'],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, setEditorText }) {
    /** The lists are long and scroll virtually, so the option is found through the filter. */
    async function findOption(field, filterPlaceholder, filterText, option) {
      await page.getByRole('button', { name: field }).click();
      await page.getByPlaceholder(filterPlaceholder).fill(filterText);
      await page.getByRole('option', { name: option }).first().click();
    }

    log('Build the pattern of an EC2 event with the pattern form and test it');
    await openPage('/eventbridge/sandbox');
    await page.getByRole('radio', { name: /Use pattern form/ }).check();
    await findOption(/^AWS service/, 'Find AWS service', 'aws.ec2', /^aws\.ec2$/);
    await findOption(
      /Event type/,
      'Find event type',
      'StateChange',
      /^EC2InstanceStateChangeNotification/,
    );
    await expectText('"EC2 Instance State-change Notification"');
    await page.getByRole('button', { name: 'Test pattern' }).click();
    await expectText('Sample event matched the event pattern.');
    await screenshot('pattern-form-matched');

    log('Match the state of the instance with the Use schema method');
    await page.getByRole('radio', { name: /Use schema/ }).check();
    await chooseOption(/^Schema registry Choose/, 'aws.events');
    await findOption(
      /^Schema Choose/,
      'Find schema',
      'EC2InstanceStateChange',
      'aws.ec2@EC2InstanceStateChangeNotification',
    );
    await page.getByRole('button', { name: /Property 2/ }).waitFor();
    await page.getByRole('button', { name: 'Add property' }).click();
    await chooseOption(/Property 3/, /^detail\.state/);
    await page.getByRole('textbox', { name: 'Value 3' }).fill('running');
    await expectText('"running"');
    await page.getByRole('button', { name: 'Test pattern' }).click();
    await expectText('Sample event matched the event pattern.');
    await screenshot('use-schema-matched');

    log('Test it against an AWS sample event of another service');
    await page.getByRole('radio', { name: 'AWS events' }).check();
    await findOption(/Sample events/, 'Find AWS event', 'ObjectCreated', /^ObjectCreated aws\.s3$/);
    await expectText('"Object Created"');
    await page.getByRole('button', { name: 'Test pattern' }).click();
    await expectText("Sample event didn't match the event pattern.");
    await screenshot('aws-sample-not-matched');

    log('Generate the output of an input transformer');
    await page.getByRole('tab', { name: 'Input transformer' }).click();
    await page.getByRole('radio', { name: 'AWS events' }).waitFor({ state: 'detached' });
    await setEditorText(
      JSON.stringify({ bucket: '$.detail.bucket.name', size: '$.detail.object.size' }),
      1,
    );
    await setEditorText(
      '{"bucket": "<bucket>", "size": <size>, "rule": "<aws.events.rule-name>"}',
      2,
    );
    await page.getByRole('button', { name: 'Generate output' }).click();
    await expectText('{"bucket": "string", "size": 0, "rule": "example-rule"}');
    await screenshot('input-transformer');
    await setEditorText('Bucket <bucket>', 2);
    await page.getByRole('button', { name: 'Generate output' }).click();
    await expectText('Invalid template');

    log(`Create rule ${ruleName} with the pattern form`);
    await api('POST', '/sqs/queues', { name: queueName });
    await openPage('/eventbridge/rules/create');
    await page.getByPlaceholder('Enter rule name').fill(ruleName);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('radio', { name: /Use pattern form/ }).check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expectText('Choose an AWS service.');
    await findOption(/^AWS service/, 'Find AWS service', 'aws.s3', /^aws\.s3$/);
    await findOption(/Event type/, 'Find event type', 'ObjectCreated', /^ObjectCreated/);
    await expectText('"Object Created"');
    await screenshot('wizard-pattern-form');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await chooseOption(/Target type 1/, 'SQS queue');
    await page.getByRole('combobox', { name: 'SQS queue' }).fill(queueName);
    await page.getByRole('option', { name: new RegExp(`:${queueName}$`) }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Create rule', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: ruleName }).waitFor();
    await expectText('"Object Created"');
    await screenshot('rule-from-form');
  },
  async cleanUp() {
    const rulePath = `/eventbridge/buses/default/rules/${ruleName}`;
    await api('DELETE', rulePath).catch(() => {});
    await api('DELETE', `/sqs/queues/${queueName}`).catch(() => {});
  },
});
