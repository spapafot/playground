// Browser smoke test for Service Connect. It sets the default namespace of a cluster, creates a
// service that offers its port in that namespace, reads its Service Connect tab, turns Service
// Connect off again, and deletes everything it made. Needs the emulator, the API and the web dev
// server.
// Usage: node scripts/smoke/ecs-service-connect.mjs [screenshot directory]
import { deleteNamespaces } from './lib/cloud-map.mjs';
import { createEcsSmoke, readApi } from './lib/ecs-smoke.mjs';
import { runSmoke } from './lib/smoke-run.mjs';

const ecs = createEcsSmoke('connect');
const serviceName = `lc-ecs-connect-svc-${ecs.suffix}`;
const servicePath = `${ecs.clusterPath}/services/${serviceName}`;
const namespace = `lc-ecs-shop-${ecs.suffix}`;

async function walk({ page, log, openPage, screenshot, expectText }) {
  log('Default namespace of the cluster');
  await openPage(`${ecs.clusterPath}/update`);
  await page.getByRole('combobox', { name: 'Default namespace' }).fill(namespace);
  await expectText('This namespace does not exist yet. It will be created.');
  await screenshot('default-namespace');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expectText(`Cluster ${ecs.clusterName} has been updated.`);

  log('Create a service that offers its port');
  await openPage(`${ecs.clusterPath}/services/create?taskDefinition=${ecs.family}:1`);
  await page.getByRole('textbox', { name: 'Service name' }).fill(serviceName);
  await page.getByRole('checkbox', { name: 'Use Service Connect' }).click();
  await page.getByRole('radio', { name: /^Client and server/ }).click();
  await page.getByRole('textbox', { name: 'DNS name 1' }).fill('web internal');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText('Use up to 127 lowercase letters');
  await page.getByRole('textbox', { name: 'DNS name 1' }).fill('web.internal');
  await screenshot('create-service-connect');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();

  log('The Service Connect tab');
  await page.getByRole('tab', { name: 'Service Connect' }).click();
  await expectText('web.internal');
  await page.getByRole('link', { name: serviceName }).last().waitFor();
  await screenshot('service-connect-tab');

  log('Turn Service Connect off');
  await openPage(`${servicePath}/update`);
  await page.getByRole('checkbox', { name: 'Use Service Connect' }).click();
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();
  const { service } = await readApi(`${ecs.clusterApi}/services/${serviceName}`);
  if (service.serviceConnect !== null) throw new Error('Service Connect is still turned on');
}

async function cleanUp() {
  await ecs.cleanUp();
  await deleteNamespaces([namespace]);
}

await ecs.setUp();
await runSmoke({
  name: 'ecs-service-connect',
  warmUpPaths: [ecs.clusterPath, servicePath],
  walk,
  cleanUp,
});
