// Browser smoke test for the ECS cluster, service and task tabs that read other services: the
// metrics of a cluster and a service, the logs of a service and a task, and the task's Networking
// and Volumes tabs. It makes a cluster and a task definition through the API and deletes
// everything again. Needs the emulator, the API and the web dev server.
// Usage: node scripts/smoke/ecs-services.mjs [screenshot directory]
import { createEcsSmoke, defaultNetwork, waitForValue } from './lib/ecs-smoke.mjs';
import { api, runSmoke } from './lib/smoke-run.mjs';

const TASK_START_TIMEOUT_MS = 90_000;

const ecs = createEcsSmoke('services');
const serviceName = `lc-ecs-services-svc-${ecs.suffix}`;
const servicePath = `${ecs.clusterPath}/services/${serviceName}`;

async function setUp() {
  await ecs.setUp({ cluster: { containerInsights: 'enabled' } });
  const { subnetIds } = await defaultNetwork();
  await api('POST', `${ecs.clusterApi}/services`, {
    serviceName,
    taskDefinition: ecs.family,
    desiredCount: 1,
    deployment: {
      minimumHealthyPercent: 100,
      maximumPercent: 200,
      circuitBreaker: { enable: false, rollback: false },
    },
    network: { subnets: subnetIds, securityGroups: [], assignPublicIp: true },
    tags: {},
  });
}

async function checkTabs({ page, log, openPage, screenshot, expectText }) {
  const task = await waitForValue(
    async () => (await ecs.listTasks()).find(({ lastStatus }) => lastStatus === 'RUNNING'),
    'a running task',
    TASK_START_TIMEOUT_MS,
  );

  log('Service and cluster metrics');
  await openPage(`${servicePath}?tab=metrics`);
  await page.getByRole('region', { name: 'CPU utilization' }).waitFor();
  await page.getByRole('region', { name: 'Task count' }).getByText('Desired').waitFor();
  await screenshot('service-metrics');
  await openPage(`${ecs.clusterPath}?tab=metrics`);
  await page.getByRole('region', { name: 'Service count' }).waitFor();
  await page.getByRole('radio', { name: '3h (3 Hours)' }).or(page.getByText('3h')).first().click();
  await screenshot('cluster-metrics');

  log('Service logs');
  await openPage(`${servicePath}?tab=logs`);
  await page.getByRole('table', { name: 'Log events' }).waitFor();
  await waitForValue(
    async () => {
      await page.getByRole('button', { name: 'Refresh logs' }).click();
      return page.getByRole('link', { name: task.taskId }).first().isVisible();
    },
    'the log events of the task',
    TASK_START_TIMEOUT_MS,
  );
  await screenshot('service-logs');

  log('Task logs, networking and volumes');
  await page.getByRole('link', { name: task.taskId }).first().click();
  await page.getByRole('heading', { level: 1, name: task.taskId }).waitFor();
  await page.getByRole('tab', { name: 'Logs' }).click();
  await page.getByRole('cell', { name: 'web', exact: true }).first().waitFor();
  await screenshot('task-logs');
  await page.getByRole('tab', { name: 'Networking' }).click();
  await page.getByText('VPC ID').waitFor();
  await page.getByRole('link', { name: /^vpc-/ }).waitFor();
  await expectText('does not route traffic to the public IP address');
  await screenshot('task-networking');
  await page.getByRole('tab', { name: 'Volumes' }).click();
  await page.getByRole('cell', { name: 'Bind mount' }).waitFor();
  await page.getByRole('cell', { name: '/scratch' }).waitFor();
  await screenshot('task-volumes');

  log('The log stream in CloudWatch');
  await page.getByRole('tab', { name: 'Logs' }).click();
  await page.getByRole('link', { name: 'View in CloudWatch' }).click();
  await page.getByRole('heading', { name: 'Log events' }).first().waitFor();
}

try {
  await setUp();
} catch (error) {
  await ecs.cleanUp();
  throw error;
}
await runSmoke({
  name: 'ecs-services',
  warmUpPaths: [servicePath, ecs.clusterPath],
  walk: checkTabs,
  cleanUp: ecs.cleanUp,
});
