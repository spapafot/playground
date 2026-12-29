// Browser smoke test for CloudFormation: a stack from an uploaded template, the tabs of its page, a
// direct update, change sets with and without changes, exports with a stack that imports one, and
// deletions. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/cloudformation.mjs [screenshot directory]
import { Buffer } from 'node:buffer';

import { createStack, deleteStacks, settleStack } from './lib/cloudformation-stacks.mjs';
import { expectTitle } from './lib/expect-title.mjs';
import { runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const stackName = `f3-cfn-smoke-${suffix}`;
const importerName = `f3-cfn-smoke-user-${suffix}`;
const exportName = `f3-cfn-smoke/${suffix}`;
const roleName = `f3-cfn-smoke-${suffix}`;
const SECRET = 'smoke-secret-value';
const DEFAULT_SECRET = 'smoke-default-secret';
const TEMPLATE = `# The orders of a test
AWSTemplateFormatVersion: '2010-09-09'
Description: Orders of a test
Parameters:
  Retention:
    Type: Number
    Description: Seconds that an order stays in the queue
  ApiKey:
    Type: String
    NoEcho: true
    Default: ${DEFAULT_SECRET}
Resources:
  Orders:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: ${stackName}
      MessageRetentionPeriod: !Ref Retention
  Worker:
    Type: AWS::IAM::Role
    Properties:
      RoleName: ${roleName}
      AssumeRolePolicyDocument:
        Version: '2012-10-17'
        Statement:
          - Effect: Allow
            Principal: { Service: lambda.amazonaws.com }
            Action: sts:AssumeRole
Outputs:
  QueueArn:
    Value: !GetAtt Orders.Arn
    Export:
      Name: ${exportName}
`;
const IMPORTING_TEMPLATE = `Resources:
  Limit:
    Type: AWS::SSM::Parameter
    Properties:
      Name: /${importerName}
      Type: String
      Value: !ImportValue ${exportName}
`;

function stackIdOf(page) {
  return decodeURIComponent(new URL(page.url()).pathname.split('/')[3]);
}

await runSmoke({
  name: 'cloudformation',
  warmUpPaths: [
    '/cloudformation/stacks',
    '/cloudformation/stacks/create',
    '/cloudformation/exports',
    '/cloudformation/stacks/f3-cfn-missing',
    '/cloudformation/stacks/f3-cfn-missing/update',
    '/cloudformation/stacks/f3-cfn-missing/drift',
    '/cloudformation/stacks/f3-cfn-missing/change-sets/create',
    '/cloudformation/stacks/f3-cfn-missing/change-sets/none',
  ],
  walk: async ({ page, log, openPage, screenshot, expectText, confirmDeletion }) => {
    const dialog = page.getByRole('dialog');
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
    const heading = (name) => page.getByRole('heading', { level: 1, name });
    const openTab = (name) => page.getByRole('tab', { name, exact: true }).click();
    const next = () => button('Next').click();

    /** The page follows the operation by itself. */
    async function waitForStatus(status) {
      await openTab('Stack info');
      await expectText(status);
    }

    async function chooseUpdate(name) {
      await button('Update stack').click();
      await page.getByRole('menuitem', { name }).click();
    }

    log('Create a stack from a template file');
    await openPage('/cloudformation/stacks');
    await expectTitle(page, 'Stack | CloudFormation');
    await page.getByRole('link', { name: 'Create stack' }).first().click();
    await heading('Create stack').waitFor();
    await next();
    await expectText('Enter the Amazon S3 URL of a template.');
    await page.getByRole('radio', { name: /^Upload a template file/ }).click();
    await page.locator('input[type=file]').setInputFiles({
      name: 'orders.yaml',
      mimeType: 'application/yaml',
      buffer: Buffer.from(TEMPLATE),
    });
    await expectText('orders.yaml');
    await next();
    await page.getByRole('textbox', { name: 'Stack name' }).fill(stackName);
    await next();
    await expectText('Enter a value.');
    await page.getByLabel('Retention').fill('3600');
    await screenshot('create-parameters');
    if ((await page.content()).includes(DEFAULT_SECRET)) {
      throw new Error('The page shows the default of a NoEcho parameter');
    }
    await page.getByLabel('ApiKey').fill(SECRET);
    await next();
    await heading('Configure stack options').waitFor();
    await button('Add new tag').click();
    await page.getByPlaceholder('Enter key').fill('team');
    await page.getByPlaceholder('Enter value').fill('web');
    await next();
    await expectText('Select every checkbox to continue.');
    await page.getByRole('checkbox', { name: /^I acknowledge/ }).click();
    await screenshot('create-options');
    await next();
    await page.getByRole('heading', { name: 'Step 1: Specify template' }).waitFor();
    await screenshot('create-review');
    await button('Submit').click();
    await expectText(/^Create initiated for arn:aws:cloudformation:/);
    await heading(stackName).waitFor();
    const stackId = stackIdOf(page);
    await expectTitle(page, `Stack ${stackName} | CloudFormation`);
    await page.getByRole('treegrid').getByText('Orders').first().waitFor();
    await waitForStatus('CREATE_COMPLETE');
    await screenshot('stack-info');

    log('Look at its tabs');
    await openTab('Events');
    await page.getByRole('treegrid').getByText('CREATE_COMPLETE').first().waitFor();
    await screenshot('events');
    await openTab('Resources');
    await page.getByRole('link', { name: new RegExp(`${roleName}$`) }).waitFor();
    await screenshot('resources');
    await openTab('Parameters');
    await expectText('****');
    await openTab('Template');
    await expectText('# The orders of a test');
    await screenshot('template');
    await openTab('Outputs');
    await page.getByRole('link', { name: exportName }).waitFor();

    log('Update it directly and keep the secret');
    await chooseUpdate('Make a direct update');
    await heading('Update stack').waitFor();
    await next();
    await page.getByRole('checkbox', { name: 'Use previous value of ApiKey' }).waitFor();
    await page.getByRole('textbox', { name: 'Retention' }).fill('7200');
    await screenshot('update-parameters');
    await next();
    await page.getByRole('checkbox', { name: /^I acknowledge/ }).click();
    await next();
    await heading(`Review ${stackName}`).waitFor();
    await screenshot('update-review');
    await button('Submit').click();
    await expectText(/^Update initiated for/);
    await waitForStatus('UPDATE_COMPLETE');

    log('Create a change set and execute it');
    await chooseUpdate('Create a change set');
    await heading(`Create change set for ${stackName}`).waitFor();
    await next();
    await page.getByRole('textbox', { name: 'Change set name' }).fill('shorter');
    await page.getByRole('textbox', { name: 'Retention' }).fill('600');
    await next();
    await page.getByRole('checkbox', { name: /^I acknowledge/ }).click();
    await next();
    await heading('Review change set').waitFor();
    await button('Create change set').click();
    await heading('shorter').waitFor();
    await expectTitle(page, 'Change set details | CloudFormation');
    await page.getByRole('radio', { name: 'Select Orders' }).click();
    await expectText(/"MessageRetentionPeriod": "?600/);
    await screenshot('change-set');
    await openTab('Input');
    await expectText('CAPABILITY_NAMED_IAM');
    await openTab('JSON changes');
    await expectText(/"resourceChange"/);
    await openTab('Validation results');
    await expectText('All deployment validations have passed.');
    await button('Execute change set').click();
    await dialog.waitFor();
    await screenshot('execute-change-set');
    await button('Execute change set', dialog).click();
    await expectText(/ has been executed$/);
    await waitForStatus('UPDATE_COMPLETE');

    log('A change set without changes, and its deletion');
    await chooseUpdate('Create a change set');
    await next();
    await page.getByRole('textbox', { name: 'Change set name' }).fill('nothing');
    await next();
    await page.getByRole('checkbox', { name: /^I acknowledge/ }).click();
    await next();
    await button('Create change set').click();
    await expectText('This change set has no changes');
    await screenshot('empty-change-set');
    await button('Delete change set').click();
    await confirmDeletion({ word: 'nothing' });
    await expectText('Change set nothing is deleted.');

    log('An export that another stack imports keeps the stack');
    await createStack(importerName, IMPORTING_TEMPLATE);
    await openPage('/cloudformation/exports');
    await page.getByRole('radio', { name: `Select ${exportName}` }).click();
    await page.getByRole('link', { name: importerName }).waitFor();
    await screenshot('exports');
    await page.getByRole('link', { name: stackName, exact: true }).click();
    await heading(stackName).waitFor();
    await button('Delete stack').click();
    await dialog.getByText(`The export ${exportName} is in use`).waitFor();
    await screenshot('delete-export-in-use');
    await button('Cancel', dialog).click();

    log('Delete both stacks');
    await openPage('/cloudformation/stacks');
    for (const name of [importerName, stackName]) {
      await page.getByRole('radio', { name: `Select ${name}`, exact: true }).click();
      await button('Delete stack').click();
      await confirmDeletion({ word: name, button: 'Delete stack' });
      await expectText(new RegExp(`^Delete initiated for .*/${name}/`));
      await page.getByRole('link', { name, exact: true }).waitFor({ state: 'detached' });
    }
    await screenshot('deleted');

    log('A deleted stack stays readable by its ID');
    const { status } = await settleStack(stackId);
    if (status !== 'DELETE_COMPLETE') throw new Error(`The stack is ${status}`);
    await openPage(`/cloudformation/stacks/${encodeURIComponent(stackId)}?tab=events`);
    await page.getByRole('treegrid').getByText('DELETE_COMPLETE').first().waitFor();
  },
  cleanUp: () => deleteStacks(suffix),
});
