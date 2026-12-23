// Browser smoke test for the optional sections of Create service and Update service that reach
// into other services: load balancing and auto scaling. It makes a cluster and a task definition through the API,
// creates and updates the service in the browser, and deletes everything again. Needs the
// emulator, the API and the web dev server.
// Usage: node scripts/smoke/ecs-service-settings.mjs [screenshot directory]
import { createEcsSmoke, expectWideColumn, readApi, waitForValue } from './lib/ecs-smoke.mjs';
import { api, runSmoke } from './lib/smoke-run.mjs';

const HEALTHY_TIMEOUT_MS = 90_000;
const LISTENER_PORT = '8080';

const ecs = createEcsSmoke('settings');
const serviceName = `lc-ecs-settings-svc-${ecs.suffix}`;
const servicePath = `${ecs.clusterPath}/services/${serviceName}`;
// Load balancer and target group names stop at 32 characters
const loadBalancerName = `lc-ecs-lb-${ecs.suffix}`;
const targetGroupName = `lc-ecs-tg-${ecs.suffix}`;

async function walk({ page, log, openPage, screenshot, expectText }) {
  log('Create a service behind a new load balancer');
  await openPage(`${ecs.clusterPath}/services/create?taskDefinition=${ecs.family}:1`);
  await page.getByRole('textbox', { name: 'Service name' }).fill(serviceName);
  await page.getByRole('checkbox', { name: 'Use load balancing' }).click();
  await page.getByRole('button', { name: /^Container web 80:80/ }).waitFor();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText('Enter a load balancer name.');
  await page.getByRole('textbox', { name: 'Load balancer name' }).fill(loadBalancerName);
  await page.getByRole('spinbutton', { name: 'Listener port' }).fill(LISTENER_PORT);
  await page.getByRole('textbox', { name: 'Target group name' }).fill(targetGroupName);
  await page.getByRole('checkbox', { name: 'Use service auto scaling' }).click();
  await page.getByRole('spinbutton', { name: 'Maximum number of tasks' }).fill('3');
  await page.getByRole('button', { name: 'Add scaling policy' }).click();
  await page.getByRole('textbox', { name: 'Policy name' }).fill('cpu');
  await screenshot('create-load-balancing');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();

  log('Load balancer health and an answer through the load balancer');
  await page.getByRole('tab', { name: 'Health and metrics' }).click();
  await expectText('Load balancer health');
  await waitForValue(
    async () => {
      const { targets } = await readApi(`/ec2/target-groups/${targetGroupName}/targets`);
      return targets.some((target) => target.state === 'healthy');
    },
    'a healthy target',
    HEALTHY_TIMEOUT_MS,
  );
  const { loadBalancer } = await readApi(`/ec2/load-balancers/elbv2/${loadBalancerName}`);
  const answer = await fetch(`http://${loadBalancer.dnsName}`);
  if (!(await answer.text()).includes('nginx')) {
    throw new Error('The load balancer did not answer with the page of the task');
  }
  await expectText(loadBalancer.dnsName);
  await screenshot('load-balancer-health');
  await page.getByRole('tab', { name: 'Configuration and networking' }).click();
  await expectText('Health check grace period');
  await screenshot('service-configuration');

  log('Auto scaling policy, its alarms and a higher minimum');
  await page.getByRole('tab', { name: 'Service auto scaling' }).click();
  await page.getByRole('cell', { name: 'Average CPU utilization' }).waitFor();
  await page.getByRole('link', { name: /AlarmHigh/ }).waitFor();
  await expectWideColumn(page, 'CloudWatch alarms');
  await screenshot('auto-scaling');
  await openPage(`${servicePath}/update`);
  await page.getByRole('spinbutton', { name: 'Desired tasks' }).fill('2');
  await page.getByRole('spinbutton', { name: 'Minimum number of tasks' }).fill('2');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();
  const { autoScaling } = await readApi(`${ecs.clusterApi}/services/${serviceName}/auto-scaling`);
  if (autoScaling?.minCapacity !== 2) throw new Error('The new minimum was not saved');

  log('Turn load balancing off');
  await openPage(`${servicePath}/update`);
  await expectText(`Target group ${targetGroupName}, container web:80`);
  await screenshot('update-load-balancing');
  await page.getByRole('radio', { name: /^Turn off load balancing/ }).click();
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Configuration and networking' }).click();
  await expectText('The service does not use load balancing.');
}

async function cleanUp() {
  await ecs.cleanUp();
  await api('DELETE', `/ec2/load-balancers/elbv2/${loadBalancerName}`);
  await api('DELETE', `/ec2/target-groups/${targetGroupName}`);
}

await ecs.setUp();
await runSmoke({
  name: 'ecs-service-settings',
  warmUpPaths: [ecs.clusterPath, servicePath],
  walk,
  cleanUp,
});
