// Browser smoke test for CloudFormation stacks that need help: a create that fails, termination
// protection, drift, a cancelled update, a rollback that is stuck and a deletion that fails. Needs
// the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/cloudformation-recovery.mjs [screenshot directory]
import {
  createStack,
  deleteStacks,
  settleStack,
  stackPage,
  startUpdate,
  waitForResource,
} from './lib/cloudformation-stacks.mjs';
import { putTextObject, removeBucket } from './lib/s3-smoke.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const names = {
  failed: `f3-cfn-failed-${suffix}`,
  invalid: `f3-cfn-invalid-${suffix}`,
  queue: `f3-cfn-queue-${suffix}`,
  bucket: `f3-cfn-bucket-${suffix}`,
};
const WAITS_FOR_A_CANCEL = 6;
const NOT_A_BUCKET_NAME = 'NOT_VALID';

function queueTemplate(visibilityTimeout, more = '') {
  return `Resources:
  Queue:
    Type: AWS::SQS::Queue
    Properties: {QueueName: ${names.queue}, VisibilityTimeout: ${visibilityTimeout}}
${more}`;
}

/** Each condition keeps the update busy for about two seconds. */
function waitConditions(count) {
  const conditions = Array.from(
    { length: count },
    (_, index) => `  Wait${index}:
    Type: AWS::CloudFormation::WaitCondition
    DependsOn: ${index === 0 ? 'Queue' : `Wait${index - 1}`}
    Properties: {Handle: !Ref Handle, Timeout: '20', Count: 1}
`,
  );
  return `  Handle: {Type: AWS::CloudFormation::WaitConditionHandle}\n${conditions.join('')}`;
}

function bucketResource(name, dependsOn) {
  return `  Files:
    Type: AWS::S3::Bucket
${dependsOn ? `    DependsOn: ${dependsOn}\n` : ''}    Properties: {BucketName: ${name}}
`;
}

await runSmoke({
  name: 'cloudformation-recovery',
  warmUpPaths: [
    '/cloudformation/stacks',
    '/cloudformation/stacks/f3-cfn-missing',
    '/cloudformation/stacks/f3-cfn-missing/drift',
  ],
  walk: async ({ page, log, openPage, screenshot, expectText, confirmDeletion }) => {
    const dialog = page.getByRole('dialog');
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });

    async function chooseAction(name) {
      await button('Stack actions').click();
      await page.getByRole('menuitem', { name }).click();
    }

    log('A create that fails names its cause');
    const failed = await createStack(
      names.failed,
      `Resources:\n${bucketResource(NOT_A_BUCKET_NAME)}  Topic: {Type: AWS::SNS::Topic, DependsOn: Files}\n`,
    );
    await openPage(stackPage(failed.id, 'events'));
    await button('View root cause').click();
    await expectText('Likely root cause');
    await screenshot('root-cause');
    if (await button('Update stack').isEnabled()) {
      throw new Error('A stack in the status ROLLBACK_COMPLETE cannot be updated');
    }

    log('A template that does not pass its check');
    const invalid = await createStack(
      names.invalid,
      'Resources:\n  Wrong: {Type: AWS::SSM::Parameter, Properties: {Type: Nope, Value: x}}\n',
    );
    await openPage(stackPage(invalid.id, 'events'));
    await page.getByRole('button', { name: 'VALIDATION_FAILED' }).first().click();
    await page.getByRole('link', { name: 'Review the errors' }).click();
    await dialog.getByText(/must be one of/).waitFor();
    await screenshot('validation-results');

    log('Termination protection keeps a stack');
    const { id: queueStackId } = await createStack(names.queue, queueTemplate(30));
    await openPage(stackPage(queueStackId));
    await chooseAction('Edit termination protection');
    await dialog.getByRole('radio', { name: 'Activated', exact: true }).click();
    await button('Save', dialog).click();
    await expectText(`Termination protection of ${names.queue} is activated.`);
    await button('Delete stack').click();
    await dialog.getByText('Termination protection is activated').waitFor();
    await screenshot('delete-protected');
    await button('Cancel', dialog).click();
    await chooseAction('Edit termination protection');
    await dialog.getByRole('radio', { name: 'Deactivated', exact: true }).click();
    await button('Save', dialog).click();
    await expectText(`Termination protection of ${names.queue} is deactivated.`);

    log('Detect the drift of a queue');
    await api('PATCH', `/sqs/queues/${names.queue}`, { attributes: { VisibilityTimeout: '77' } });
    await chooseAction('Detect drift');
    await page.getByRole('heading', { level: 1, name: 'Drifts' }).waitFor();
    await expectText('DRIFTED');
    await page.getByRole('radio', { name: 'Select Queue' }).click();
    await expectText('/VisibilityTimeout');
    await screenshot('drift');

    log('Cancel an update');
    await startUpdate(queueStackId, queueTemplate(40, waitConditions(WAITS_FOR_A_CANCEL)));
    await openPage(stackPage(queueStackId));
    await chooseAction('Cancel update stack');
    await button('Cancel update', dialog).click();
    await expectText('UPDATE_ROLLBACK_COMPLETE');
    await screenshot('cancelled');

    log('Continue a rollback that is stuck');
    await startUpdate(
      queueStackId,
      queueTemplate(50, waitConditions(1) + bucketResource(NOT_A_BUCKET_NAME, 'Wait0')),
    );
    // The rollback fails when the queue goes after its update and before the update fails
    await waitForResource(queueStackId, 'Wait0', 'CREATE_IN_PROGRESS');
    await api('DELETE', `/sqs/queues/${names.queue}`);
    await openPage(stackPage(queueStackId));
    await expectText('UPDATE_ROLLBACK_FAILED');
    await chooseAction('Continue update rollback');
    await dialog.getByRole('checkbox', { name: /^Queue/ }).click();
    await screenshot('continue-rollback');
    await button('Continue update rollback', dialog).click();
    await expectText('UPDATE_ROLLBACK_COMPLETE');

    log('Retain the bucket whose deletion failed');
    const { id: bucketStackId } = await createStack(
      names.bucket,
      `Resources:\n${bucketResource(names.bucket)}`,
    );
    await putTextObject(names.bucket, 'order.txt', 'one order');
    await openPage(stackPage(bucketStackId));
    await button('Delete stack').click();
    await confirmDeletion({ word: names.bucket, button: 'Delete stack' });
    await expectText('DELETE_FAILED');
    await button('Delete stack').click();
    await dialog.getByRole('radio', { name: /^Delete the stack but retain resources/ }).click();
    await dialog.getByRole('button', { name: /^Resources to retain/ }).click();
    await page.getByRole('option', { name: /^Files/ }).click();
    await page.keyboard.press('Escape');
    await screenshot('delete-retain');
    await confirmDeletion({ word: names.bucket, button: 'Delete stack' });
    const deleted = await settleStack(bucketStackId);
    if (deleted?.status !== 'DELETE_COMPLETE') throw new Error(`The stack is ${deleted?.status}`);
    const buckets = await (await api('GET', '/s3/buckets')).json();
    if (!buckets.buckets.some(({ name }) => name === names.bucket)) {
      throw new Error('The retained bucket is gone');
    }
  },
  cleanUp: async () => {
    // A bucket with an object in it would stop the deletion of its stack
    await removeBucket(names.bucket).catch((error) => console.warn(`Clean-up: ${error.message}`));
    await deleteStacks(suffix);
  },
});
