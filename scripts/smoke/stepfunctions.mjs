// Browser smoke test for Step Functions: creating a state machine with a new role, executions that
// succeed, fail, are redriven and stopped, editing the definition, versions, an alias, tags, an
// Express copy and deleting. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/stepfunctions.mjs [screenshot directory]
import { setTimeout as sleep } from 'node:timers/promises';

import { expectTitle } from './lib/expect-title.mjs';
import { api, receiveBodies, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const machineName = `f3-sfn-smoke-${suffix}`;
const expressName = `${machineName}-express`;
const queueName = `f3-sfn-smoke-${suffix}`;
const logGroupName = `/aws/vendedlogs/states/${expressName}-Logs`;
const MACHINE_PATH = `/stepfunctions/state-machines/${machineName}`;
const EXECUTION_NAME = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
const DELETE_ATTEMPTS = 40;
const DELETE_INTERVAL_MS = 500;
/** The code editor reports changes after a short delay. */
const EDITOR_SETTLE_MS = 500;

/** "order" sends a message, "fail" fails, and "wait" runs long enough to be stopped. */
function definition(queueUrl, comment) {
  return JSON.stringify(
    {
      Comment: comment,
      StartAt: 'Check',
      States: {
        Check: {
          Type: 'Choice',
          Choices: [
            { Variable: '$.kind', StringEquals: 'fail', Next: 'Refuse' },
            { Variable: '$.kind', StringEquals: 'wait', Next: 'Pause' },
          ],
          Default: 'Send',
        },
        Send: {
          Type: 'Task',
          Resource: 'arn:aws:states:::sqs:sendMessage',
          Parameters: { QueueUrl: queueUrl, 'MessageBody.$': '$' },
          End: true,
        },
        Pause: { Type: 'Wait', Seconds: 10, End: true },
        Refuse: { Type: 'Fail', Error: 'Example', Cause: 'Asked to fail' },
      },
    },
    null,
    2,
  );
}

const EXPRESS_DEFINITION = JSON.stringify(
  {
    StartAt: 'Answer',
    States: { Answer: { Type: 'Pass', Result: { answer: 42 }, End: true } },
  },
  null,
  2,
);

/** Every resource gets its try, whatever fails. */
async function attempt(what, action) {
  try {
    await action();
  } catch (error) {
    console.warn(`Clean-up of ${what}: ${error.message}`);
  }
}

async function deleteStateMachine(name) {
  await api('DELETE', `/stepfunctions/state-machines/${name}`);
  // It stays until its last execution has ended
  for (let index = 0; index < DELETE_ATTEMPTS; index += 1) {
    const response = await api('GET', `/stepfunctions/state-machines/${name}`);
    if (response.status === 404) return;
    await sleep(DELETE_INTERVAL_MS);
  }
  throw new Error(`State machine ${name} is still there`);
}

async function cleanUp() {
  for (const name of [machineName, expressName]) {
    await attempt(name, () => deleteStateMachine(name));
  }
  await attempt('the roles', async () => {
    const { roles } = await (await api('GET', '/stepfunctions/service-roles')).json();
    for (const { name } of roles.filter((role) => role.name.includes(machineName))) {
      await api('DELETE', `/stepfunctions/service-roles/${name}`);
    }
  });
  await attempt('the queue', () => api('DELETE', `/sqs/queues/${queueName}`));
  await attempt('the log group', () =>
    api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`),
  );
}

await runSmoke({
  name: 'stepfunctions',
  warmUpPaths: [
    '/stepfunctions/state-machines',
    '/stepfunctions/create-state-machine',
    '/stepfunctions/state-machines/f3-sfn-missing',
    '/stepfunctions/state-machines/f3-sfn-missing/edit',
    '/stepfunctions/state-machines/f3-sfn-missing/create-alias',
    '/stepfunctions/state-machines/f3-sfn-missing/aliases/live',
    '/stepfunctions/state-machines/f3-sfn-missing/versions/1',
    '/stepfunctions/state-machines/f3-sfn-missing/executions/one',
  ],
  walk: async ({ page, log, openPage, screenshot, expectText, chooseOption, setEditorText }) => {
    const dialog = page.getByRole('dialog');
    const steps = page.getByRole('table', { name: 'Table view' });
    async function submitExecution(input) {
      await dialog.getByRole('button', { name: 'Format JSON' }).waitFor();
      const editor = dialog.locator('.ace_editor');
      await editor.waitFor();
      await editor.evaluate((element, text) => element.env.editor.setValue(text, 1), input);
      await sleep(EDITOR_SETTLE_MS);
      await dialog.getByRole('button', { name: 'Start execution' }).click();
    }

    /** Starts an execution and waits for its page, which can follow the page of another one. */
    async function startExecution(input) {
      const name = await dialog.getByRole('textbox', { name: 'Name' }).inputValue();
      await submitExecution(input);
      await page.getByRole('heading', { level: 1, name }).waitFor();
    }

    log('Create a state machine with a new role');
    const queue = await (await api('POST', '/sqs/queues', { name: queueName })).json();
    await openPage('/stepfunctions/state-machines');
    await expectTitle(page, 'State machines | Step Functions');
    await page.getByRole('link', { name: 'Create state machine' }).first().click();
    await setEditorText('{ "StartAt": "Check" ');
    await expectText(/^Problems that keep you from saving/);
    await screenshot('definition-problem');
    await setEditorText(definition(queue.url, 'First'));
    await expectText('Step Functions finds no problem');
    await screenshot('create-code');
    await page.getByRole('button', { name: 'Config' }).click();
    await page.getByRole('textbox', { name: 'State machine name' }).fill(machineName);
    await page.getByRole('button', { name: 'Review auto-generated permissions' }).click();
    await page
      .getByRole('table', { name: 'Role permissions' })
      .getByText('sqs:SendMessage')
      .waitFor();
    await page.getByRole('button', { name: 'Additional configuration' }).click();
    await page.getByRole('checkbox', { name: 'Publish version on creation' }).check();
    await page.getByRole('button', { name: 'Add new tag' }).click();
    await page.getByPlaceholder('Enter key').fill('team');
    await page.getByPlaceholder('Enter value').fill('shop');
    await screenshot('create-config');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.waitForURL(`**${MACHINE_PATH}`);
    await expectText(`State machine ${machineName} was created.`);
    await page.getByRole('tab', { name: 'Executions' }).waitFor();
    await screenshot('state-machine');

    log('An execution that sends a message');
    await page.getByRole('button', { name: 'Start execution' }).first().click();
    await screenshot('start-execution');
    await startExecution('{"kind":"order","order":17}');
    await steps.getByRole('link', { name: `SQS: ${queueName}` }).waitFor();
    await page.getByRole('row', { name: /ExecutionSucceeded/ }).waitFor();
    await steps.getByRole('radio', { name: /^Select Send/ }).check();
    await page.getByLabel('State output', { exact: true }).waitFor();
    await screenshot('execution-succeeded');
    await page.getByRole('button', { name: 'Details of event 2', exact: true }).click();
    await page.getByLabel('Event 2', { exact: true }).waitFor();
    await screenshot('execution-event');
    const bodies = await receiveBodies(queueName);
    if (!bodies.some((body) => JSON.parse(body).order === 17)) {
      throw new Error(`The queue has no message of the execution: ${JSON.stringify(bodies)}`);
    }

    log('An execution that fails, and its redrive');
    await page.getByRole('button', { name: 'New execution' }).click();
    await startExecution('{"kind":"fail"}');
    await expectText(/in step: Refuse/);
    await page.getByRole('button', { name: 'View step details' }).click();
    await page.getByRole('heading', { name: 'Refuse' }).waitFor();
    await screenshot('execution-failed');
    await page.getByRole('button', { name: 'Redrive from failure' }).click();
    await screenshot('redrive');
    await dialog.getByRole('button', { name: 'Redrive execution' }).click();
    await expectText('Redrive count');
    await page.getByRole('row', { name: /ExecutionRedriven/ }).waitFor();

    log('Stop an execution');
    await page.getByRole('button', { name: 'New execution' }).click();
    await startExecution('{"kind":"wait"}');
    await steps.getByText('In progress').waitFor();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Stop execution' }).click();
    await dialog.getByRole('textbox', { name: /^Error/ }).fill('Canceled');
    await screenshot('stop-execution');
    await dialog.getByRole('button', { name: 'Stop execution' }).click();
    await steps.getByText('Canceled').waitFor();
    await screenshot('execution-stopped');

    log('Edit the definition');
    await openPage(`${MACHINE_PATH}/edit`);
    await setEditorText(definition(queue.url, 'Second'));
    await expectText('Step Functions finds no problem');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expectText(`State machine ${machineName} was saved.`);
    await page.getByRole('button', { name: 'Config' }).click();
    await screenshot('edit-config');
    await page.getByRole('link', { name: 'Exit' }).click();
    await page.getByRole('link', { name: 'Edit' }).waitFor();

    log('Executions, versions and an alias');
    await openPage(MACHINE_PATH);
    await page.getByRole('row', { name: /Aborted/ }).waitFor();
    await screenshot('executions');
    await page.getByRole('tab', { name: 'Versions' }).click();
    await page.getByRole('button', { name: 'Publish new version' }).first().click();
    await dialog.getByRole('textbox').fill('With the second comment');
    await dialog.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('row', { name: /With the second comment/ }).waitFor();
    await screenshot('versions');
    await openPage(`${MACHINE_PATH}/create-alias`);
    await page.getByRole('textbox', { name: 'Alias name' }).fill('live');
    await chooseOption(/First version/, /^2/);
    await page.getByRole('checkbox', { name: 'Split traffic between two versions' }).check();
    await chooseOption(/Second version/, /^1/);
    await page
      .getByRole('textbox', { name: 'Traffic percentage of the first version' })
      .fill('100');
    await screenshot('create-alias');
    await page.getByRole('button', { name: 'Create alias' }).click();
    await page.getByRole('link', { name: 'live' }).click();
    await expectTitle(page, `${machineName} alias live`);
    await page.getByRole('button', { name: 'Start execution' }).first().click();
    await startExecution('{"kind":"order","order":18}');
    await page.getByRole('link', { name: 'live' }).waitFor();
    await openPage(`${MACHINE_PATH}/aliases/live`);
    await page.getByRole('link', { name: EXECUTION_NAME }).waitFor();
    await screenshot('alias');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByPlaceholder('delete').fill('delete');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expectText('Alias live was deleted.');
    await openPage(`${MACHINE_PATH}/versions/1`);
    await page.getByRole('tab', { name: 'Definition' }).click();
    await expectText(/"Comment": "First"/);
    await screenshot('version');

    log('The other tabs');
    await openPage(`${MACHINE_PATH}?tab=tags`);
    await page.getByRole('button', { name: 'Manage tags' }).click();
    await dialog.getByPlaceholder('Enter value').fill('store');
    await dialog.getByRole('button', { name: /^Save/ }).click();
    await page.getByRole('cell', { name: 'store' }).waitFor();
    await screenshot('tags');
    for (const tab of ['Monitoring', 'Logging', 'Definition', 'Aliases']) {
      await page.getByRole('tab', { name: tab }).click();
      await page.getByRole('tab', { name: tab, selected: true }).waitFor();
      await page.waitForLoadState('networkidle').catch(() => {});
      await screenshot(tab.toLowerCase());
    }

    log('An Express state machine');
    await openPage('/stepfunctions/create-state-machine');
    await setEditorText(EXPRESS_DEFINITION);
    await page.getByRole('button', { name: 'Config' }).click();
    await page.getByRole('textbox', { name: 'State machine name' }).fill(expressName);
    await page.getByRole('radio', { name: /^Express/ }).check();
    await page.getByRole('combobox', { name: 'CloudWatch log group' }).waitFor();
    await screenshot('create-express');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.waitForURL(`**/state-machines/${expressName}`);
    await page.getByRole('button', { name: 'Start execution' }).first().click();
    await submitExecution('{}');
    await dialog.getByText(/"answer": 42/).waitFor();
    await screenshot('express-result');
    await dialog.getByRole('link', { name: logGroupName }).click();
    await expectTitle(page, logGroupName);

    log('Copy to new and delete from the list');
    await openPage('/stepfunctions/state-machines');
    await page.getByRole('radio', { name: `Select ${machineName}`, exact: true }).check();
    await page.getByRole('checkbox', { name: 'View execution counts' }).check();
    await page.getByRole('columnheader', { name: 'Aborted' }).waitFor();
    await screenshot('list');
    await page.getByRole('link', { name: 'Copy to new' }).click();
    await page.getByRole('heading', { name: `${machineName}-copy` }).waitFor();
    await page.getByRole('link', { name: 'Cancel' }).click();
    await page.getByRole('radio', { name: `Select ${expressName}` }).check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByRole('textbox').fill(expressName);
    await screenshot('delete');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('link', { name: expressName, exact: true }).waitFor({ state: 'detached' });
  },
  cleanUp,
});
