// Browser smoke test for the EBS volumes of tasks. It makes a revision that leaves a volume to the
// deployment, runs a task with a volume of its own, finds that volume on the task page and in EC2,
// reads the warning on Create service, and stops the task, which deletes the volume. Needs the
// emulator, the API and the web dev server.
// Usage: node scripts/smoke/ecs-launch-volume.mjs [screenshot directory]
import { createEcsSmoke, readApi, waitForValue } from './lib/ecs-smoke.mjs';
import { api, runSmoke } from './lib/smoke-run.mjs';

const TASK_START_TIMEOUT_MS = 90_000;
const INFRASTRUCTURE_ROLE_API = '/iam/roles/ecsInfrastructureRole';

const ecs = createEcsSmoke('volume');
const revisionPath = `/ecs/task-definitions/${ecs.family}/2`;
let hadInfrastructureRole = false;

async function walk({ page, log, openPage, screenshot, expectText }) {
  log('A revision that leaves its volume to the deployment');
  await openPage(`/ecs/task-definitions/${ecs.family}/1/create-revision`);
  await page.getByRole('button', { name: / Volume type / }).click();
  await page.getByRole('option', { name: /^Configure at deployment/ }).click();
  await screenshot('create-revision');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText(`Task definition ${ecs.family}:2 has been successfully created.`);
  await page.getByRole('tab', { name: 'Storage' }).click();
  await page.getByRole('cell', { name: 'Configure at deployment' }).waitFor();

  log('Run a task with an EBS volume');
  await openPage(`${ecs.clusterPath}/run-task?taskDefinition=${ecs.family}:2`);
  await page.getByRole('spinbutton', { name: 'Size (GiB)' }).fill('12');
  await screenshot('run-task');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText('Created 1 task.');
  const { taskId } = await waitForValue(
    async () => (await ecs.listTasks()).find(({ lastStatus }) => lastStatus === 'RUNNING'),
    'a running task',
    TASK_START_TIMEOUT_MS,
  );

  log('The volume on the task page and in EC2');
  await openPage(`${ecs.clusterPath}/tasks/${taskId}?tab=volumes`);
  await page.getByRole('cell', { name: 'Amazon EBS' }).waitFor();
  await screenshot('task-volumes');
  await page.getByRole('link', { name: /^vol-/ }).click();
  await expectText('12 GiB');

  log('The warning on Create service');
  await openPage(`${ecs.clusterPath}/services/create?taskDefinition=${ecs.family}:2`);
  await expectText('The emulator creates such volumes only for Run task');
  await screenshot('create-service-warning');

  log('The volume goes with the task');
  await api('POST', `${ecs.clusterApi}/tasks/stop`, { taskIds: [taskId] });
  await waitForValue(async () => {
    const { volumes } = await readApi('/ec2/volumes');
    return !volumes.some(({ tags }) => JSON.stringify(tags).includes(taskId));
  }, 'the volume to be deleted');
}

async function cleanUp() {
  await ecs.cleanUp();
  await api('POST', `/ecs/task-definitions/${ecs.family}/2/deregister`);
  await api('DELETE', `/ecs/task-definitions/${ecs.family}/2`);
  if (!hadInfrastructureRole) await api('DELETE', INFRASTRUCTURE_ROLE_API);
}

await ecs.setUp();
hadInfrastructureRole = (await readApi(INFRASTRUCTURE_ROLE_API)) !== null;
await runSmoke({
  name: 'ecs-launch-volume',
  warmUpPaths: [ecs.clusterPath, revisionPath.replace(/2$/, '1')],
  walk,
  cleanUp,
});
