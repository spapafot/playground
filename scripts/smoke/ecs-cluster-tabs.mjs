// Browser smoke test for the tabs of the cluster page that reach into EventBridge: scheduled
// tasks. It makes a cluster and a task definition through the API, creates, runs, edits, turns
// off and deletes a schedule in the browser, and deletes everything again. Needs the emulator,
// the API and the web dev server.
// Usage: node scripts/smoke/ecs-cluster-tabs.mjs [screenshot directory]
import { createEcsSmoke, readApi, waitForValue } from './lib/ecs-smoke.mjs';
import { api, runSmoke } from './lib/smoke-run.mjs';

// A rate of one minute can take that long to run first
const FIRST_RUN_TIMEOUT_MS = 90_000;

const ecs = createEcsSmoke('tabs');
const ruleName = `lc-ecs-tabs-tick-${ecs.suffix}`;

async function walk({
  page,
  log,
  openPage,
  screenshot,
  expectText,
  chooseOption,
  confirmDeletion,
}) {
  log('Create a schedule');
  await openPage(`${ecs.clusterPath}?tab=scheduled-tasks`);
  await expectText('No scheduled tasks');
  await page.getByRole('button', { name: 'Create scheduled task', exact: true }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Create scheduled task' }).waitFor();
  await page.getByRole('button', { name: 'Create scheduled task', exact: true }).click();
  await expectText('Enter a rule name.');
  await page.getByRole('textbox', { name: 'Scheduled rule name' }).fill(ruleName);
  await page.getByRole('spinbutton', { name: 'Rate value' }).fill('1');
  await chooseOption(/^Task definition family/, ecs.family);
  await page.getByRole('button', { name: 'Task overrides - optional' }).click();
  await page
    .getByRole('textbox', { name: 'Command override for web' })
    .fill('sh,-c,echo from the schedule');
  await screenshot('create-scheduled-task');
  await page.getByRole('button', { name: 'Create scheduled task', exact: true }).click();
  await page.getByRole('row', { name: new RegExp(ruleName) }).waitFor();
  await expectText('rate(1 minute)');
  await screenshot('scheduled-tasks');

  log('The schedule runs its task');
  const startedBy = `events-rule/${ruleName}`;
  await waitForValue(
    async () => (await ecs.listTasks('ANY')).some((task) => task.startedBy === startedBy),
    'a task that the schedule started',
    FIRST_RUN_TIMEOUT_MS,
  );

  log('Turn the schedule off, edit it and delete it');
  await page.getByRole('radio', { name: new RegExp(ruleName) }).click();
  await page.getByRole('button', { name: 'Disable', exact: true }).click();
  await expectText(`Scheduled task ${ruleName} was disabled.`);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${ruleName}` }).waitFor();
  await page.getByRole('radio', { name: /^Cron expression/ }).click();
  await page.getByRole('spinbutton', { name: 'Number of tasks' }).fill('2');
  await screenshot('edit-scheduled-task');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Scheduled task ${ruleName} was updated.`);
  await expectText('cron(0 12 * * ? *)');
  const { scheduledTask } = await readApi(`${ecs.clusterApi}/scheduled-tasks/${ruleName}`);
  if (scheduledTask.state !== 'DISABLED' || scheduledTask.taskCount !== 2) {
    throw new Error(`The edit was saved as ${JSON.stringify(scheduledTask)}`);
  }
  if (scheduledTask.containerOverrides[0]?.command?.[2] !== 'echo from the schedule') {
    throw new Error('The edit lost the command override');
  }
  await page.getByRole('radio', { name: new RegExp(ruleName) }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText(`Scheduled task ${ruleName} was deleted.`);
  await expectText('No scheduled tasks');
}

async function cleanUp() {
  await api('DELETE', `/eventbridge/buses/default/rules/${ruleName}`);
  await ecs.cleanUp();
}

await ecs.setUp();
await runSmoke({
  name: 'ecs-cluster-tabs',
  warmUpPaths: [ecs.clusterPath, `${ecs.clusterPath}/scheduled-tasks/create`],
  walk,
  cleanUp,
});
