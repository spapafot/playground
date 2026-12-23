// Browser smoke test for service discovery. It creates a service that registers its task in a new
// AWS Cloud Map service, reads the registered task on the service page, takes the service out of
// its registry, puts it back with the existing Cloud Map service, and deletes everything it made.
// Needs the emulator, the API and the web dev server.
// Usage: node scripts/smoke/ecs-service-discovery.mjs [screenshot directory]
import { deleteNamespaces } from './lib/cloud-map.mjs';
import { createEcsSmoke, readApi } from './lib/ecs-smoke.mjs';
import { runSmoke } from './lib/smoke-run.mjs';

const ecs = createEcsSmoke('discovery');
const serviceName = `lc-ecs-discovery-svc-${ecs.suffix}`;
const servicePath = `${ecs.clusterPath}/services/${serviceName}`;
const namespace = `lc-ecs-${ecs.suffix}.local`;
const dnsName = `web.${namespace}`;

async function readRegistry() {
  return (await readApi(`${ecs.clusterApi}/services/${serviceName}`)).service.serviceDiscovery;
}

async function walk({ page, log, openPage, screenshot, expectText }) {
  const toggle = () => page.getByRole('checkbox', { name: 'Use service discovery' });

  async function submitUpdate() {
    await page.getByRole('button', { name: 'Update', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();
  }

  log('Create a service that registers its task');
  await openPage(`${ecs.clusterPath}/services/create?taskDefinition=${ecs.family}:1`);
  await page.getByRole('textbox', { name: 'Service name' }).fill(serviceName);
  await toggle().click();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText('Choose or enter a namespace.');
  await page.getByRole('combobox', { name: 'DNS namespace' }).fill(namespace);
  await expectText('This namespace does not exist yet. It will be created.');
  await page.getByRole('textbox', { name: 'Service discovery name' }).fill('web');
  await expectText(`DNS name: ${dnsName}`);
  await page.getByRole('button', { name: /DNS record type/ }).click();
  await page.getByRole('option', { name: /^SRV/ }).click();
  await page.getByRole('button', { name: /^Container port to register/ }).waitFor();
  await screenshot('create-service-discovery');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: serviceName, exact: true }).waitFor();

  log('The registered task');
  await page.getByRole('tab', { name: 'Configuration and networking' }).click();
  await expectText(dnsName);
  await expectText('Registered tasks');
  await expectText('Healthy');
  await screenshot('registered-task');

  log('Take the service out of its registry');
  const { serviceId } = await readRegistry();
  await openPage(`${servicePath}/update`);
  await toggle().click();
  await submitUpdate();
  if ((await readRegistry()) !== null) throw new Error('The service is still in its registry');

  log('Use the existing Cloud Map service');
  await openPage(`${servicePath}/update`);
  await toggle().click();
  await page.getByRole('radio', { name: 'Select existing service discovery service' }).click();
  await page.getByRole('button', { name: /^Existing service discovery service/ }).click();
  await page.getByRole('option', { name: new RegExp(dnsName) }).click();
  await screenshot('existing-service');
  await submitUpdate();
  const registry = await readRegistry();
  if (registry?.serviceId !== serviceId) throw new Error('The service has another registry');
}

async function cleanUp() {
  await ecs.cleanUp();
  await deleteNamespaces([namespace]);
}

await ecs.setUp();
await runSmoke({
  name: 'ecs-service-discovery',
  warmUpPaths: [ecs.clusterPath, servicePath],
  walk,
  cleanUp,
});
