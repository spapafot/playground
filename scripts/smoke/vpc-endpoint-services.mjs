// Browser smoke test for VPC endpoint services. Needs the API, the web dev server and the
// emulator running. Usage: node scripts/smoke/vpc-endpoint-services.mjs [screenshot directory]
//
// It creates its own VPC and subnets in 10.240.0.0/16-10.254.0.0/16, two Network Load Balancers
// and a Gateway Load Balancer through the API. From the pages it creates an endpoint service,
// changes each of its settings, accepts one endpoint and rejects another, and deletes the
// service. Clean-up deletes what is left.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 240;
const SECOND_OCTET_COUNT = 15;

const prefix = `lc-vpc-smoke-es-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const privateDnsName = `${uniqueSuffix()}.example.com`;

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = {
  vpcId: null,
  subnetIds: [],
  loadBalancerNames: [],
  serviceIds: [],
  endpointIds: [],
};

async function createLoadBalancer(name, type) {
  await api('POST', '/ec2/load-balancers', {
    name,
    type,
    ...(type === 'network' ? { scheme: 'internal' } : {}),
    subnetIds: created.subnetIds,
  });
  created.loadBalancerNames.push(name);
}

async function createNetwork() {
  const vpcResponse = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-vpc`,
    cidrBlock: `10.${secondOctet}.0.0/16`,
  });
  created.vpcId = (await vpcResponse.json()).vpc.vpcId;
  await api('PATCH', `/vpc/vpcs/${created.vpcId}/settings`, { dnsHostnames: true });
  const subnetResponse = await api('POST', '/vpc/subnets', {
    vpcId: created.vpcId,
    subnets: ['a', 'b'].map((zone, index) => ({
      name: `${prefix}-${zone}`,
      cidrBlock: `10.${secondOctet}.${index + 1}.0/24`,
      availabilityZone: `us-east-1${zone}`,
    })),
  });
  created.subnetIds = (await subnetResponse.json()).subnets.map((subnet) => subnet.subnetId);
  await createLoadBalancer(`${prefix}-a`, 'network');
  await createLoadBalancer(`${prefix}-b`, 'network');
  await createLoadBalancer(`${prefix}-g`, 'gateway');
}

async function chooseAction({ page }, action) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

async function saveSetting({ page, expectText }, serviceId) {
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Endpoint service ${serviceId} was modified.`);
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}

async function walkCreate(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage('/vpc/endpoint-services/create');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-service`);
  await page.getByRole('radio', { name: /^Gateway/ }).check();
  await page.getByRole('checkbox', { name: `Select ${prefix}-g` }).waitFor();
  await screenshot('create-gateway-type');
  await page.getByRole('radio', { name: /^Network/ }).check();
  await page.getByRole('button', { name: 'Create endpoint service', exact: true }).click();
  await expectText('Select at least one load balancer.');
  await page.getByRole('checkbox', { name: `Select ${prefix}-a` }).check();
  await expectText('Included Availability Zones: us-east-1a, us-east-1b');
  await screenshot('create-endpoint-service');
  await page.getByRole('button', { name: 'Create endpoint service', exact: true }).click();
  await expectText(/Endpoint service vpce-svc-\w+ was created\./);
  const serviceId = new URL(page.url()).pathname.split('/').pop();
  created.serviceIds.push(serviceId);
  await page.getByRole('heading', { level: 1, name: serviceId }).waitFor();
  await page.getByRole('link', { name: `${prefix}-a` }).waitFor();
  await screenshot('endpoint-service');
  log(`Created endpoint service ${serviceId}`);
  return serviceId;
}

async function walkSettings(tools, serviceId) {
  const { page, log, screenshot, expectText } = tools;
  await page.getByRole('button', { name: 'Associate or disassociate load balancers' }).click();
  await page.getByRole('checkbox', { name: `Select ${prefix}-b` }).check();
  await screenshot('manage-load-balancers');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`The load balancers of ${serviceId} were saved.`);
  await page.getByRole('link', { name: `${prefix}-b` }).waitFor();

  await chooseAction(tools, 'Modify private DNS name');
  await page.getByRole('checkbox', { name: /^Associate a private DNS name/ }).check();
  await page.getByRole('textbox', { name: 'Private DNS name' }).fill(privateDnsName);
  await screenshot('private-dns-name');
  await saveSetting(tools, serviceId);
  await page.getByText('Pending verification', { exact: true }).waitFor();

  await chooseAction(tools, 'Verify domain ownership for private DNS name');
  await screenshot('verify-domain');
  await page.getByRole('dialog').getByRole('button', { name: 'Verify' }).click();
  await expectText(`The verification of ${privateDnsName} was started.`);
  await page.getByText('Verified', { exact: true }).waitFor();
  await screenshot('domain-verified');

  await chooseAction(tools, 'Modify supported IP address types');
  await page.getByRole('checkbox', { name: /^IPv6/ }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expectText('IPv6 needs load balancers with the IP address type dualstack.');
  await screenshot('ip-address-types');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  log('Changed the load balancers and the private DNS name, and verified the domain');
}

/** Creates an endpoint for the service: the form starts with the name of the service. */
async function createEndpoint(tools, serviceId, { usesPrivateDnsName }) {
  const { page, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`/vpc/endpoint-services/${serviceId}?tab=endpoint-connections`);
  await page.getByRole('button', { name: 'Create endpoint' }).first().click();
  await page.getByRole('button', { name: 'Verify service' }).click();
  await expectText(/Service name verified/);
  await chooseOption(/^VPC/, new RegExp(created.vpcId));
  // Two endpoints of one VPC cannot have the same private DNS name
  await page.getByRole('checkbox', { name: /^Enable DNS name/ }).setChecked(usesPrivateDnsName);
  await page.getByRole('checkbox', { name: 'Select us-east-1a' }).check();
  await screenshot('create-endpoint');
  await page.getByRole('button', { name: 'Create endpoint', exact: true }).click();
  await expectText(/Endpoint vpce-\w+ was created\./);
  const endpointId = new URL(page.url()).pathname.split('/').pop();
  created.endpointIds.push(endpointId);
  await page.getByRole('link', { name: new RegExp(serviceId) }).waitFor();
  await screenshot('endpoint-of-service');
  return endpointId;
}

async function answerConnection(tools, { serviceId, endpointId, answer, done, state }) {
  const { page, openPage, screenshot, expectText } = tools;
  await openPage(`/vpc/endpoint-services/${serviceId}?tab=endpoint-connections`);
  await page.getByRole('radio', { name: `Select ${endpointId}` }).check();
  await page.getByRole('button', { name: 'Actions for endpoint connections' }).click();
  await screenshot(`connection-actions-${done}`);
  await page.getByRole('menuitem', { name: `${answer} endpoint connection request` }).click();
  await screenshot(`connection-dialog-${done}`);
  await page.getByRole('dialog').getByRole('button', { name: answer, exact: true }).click();
  await expectText(`The connection request of ${endpointId} was ${done}.`);
  await page.getByRole('row', { name: new RegExp(`${endpointId}.*${state}`) }).waitFor();
  await screenshot(`connection-${done}`);
}

async function walkConnections(tools, serviceId) {
  const acceptedId = await createEndpoint(tools, serviceId, { usesPrivateDnsName: true });
  await answerConnection(tools, {
    serviceId,
    endpointId: acceptedId,
    answer: 'Accept',
    done: 'accepted',
    state: 'Available',
  });
  await chooseAction(tools, 'Modify endpoint acceptance setting');
  await tools.screenshot('acceptance-setting');
  await tools.page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  const rejectedId = await createEndpoint(tools, serviceId, { usesPrivateDnsName: false });
  await answerConnection(tools, {
    serviceId,
    endpointId: rejectedId,
    answer: 'Reject',
    done: 'rejected',
    state: 'Rejected',
  });
  tools.log('Accepted one endpoint connection and rejected another');
}

async function deleteEndpoint(endpointId) {
  const response = await api('GET', `/vpc/endpoints/${endpointId}`);
  if (!response.ok) return;
  const { endpoint } = await response.json();
  if (!endpoint.state?.startsWith('delete')) await api('DELETE', `/vpc/endpoints/${endpointId}`);
}

async function walkList(tools, serviceId) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  for (const endpointId of created.endpointIds) await deleteEndpoint(endpointId);
  await openPage('/vpc/endpoint-services');
  await page.getByRole('searchbox').fill(serviceId);
  await page.getByRole('radio', { name: `Select ${serviceId}` }).check();
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await screenshot('endpoint-services');
  await page.getByRole('menuitem', { name: 'Delete endpoint service' }).click();
  await screenshot('delete-endpoint-service');
  await confirmDeletion();
  await expectText(`Endpoint service ${serviceId} was deleted.`);
  await page.getByRole('radio', { name: `Select ${serviceId}` }).waitFor({ state: 'detached' });
  await screenshot('endpoint-service-deleted');
  await openPage('/vpc');
  await page.getByRole('link', { name: /^\d+ Endpoint Services$/ }).waitFor();
  await screenshot('dashboard');
  log('Deleted the endpoint service from the list');
}

async function cleanUp() {
  for (const endpointId of created.endpointIds) await deleteEndpoint(endpointId);
  for (const serviceId of created.serviceIds) {
    await api('DELETE', `/vpc/endpoint-services/${serviceId}`);
  }
  for (const name of created.loadBalancerNames)
    await api('DELETE', `/ec2/load-balancers/elbv2/${name}`);
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
}

await runSmoke({
  name: 'vpc-endpoint-services',
  warmUpPaths: ['/vpc/endpoint-services', '/vpc/endpoint-services/create', '/vpc/endpoints/create'],
  async walk(tools) {
    await createNetwork();
    const serviceId = await walkCreate(tools);
    await walkSettings(tools, serviceId);
    await walkConnections(tools, serviceId);
    await walkList(tools, serviceId);
  },
  cleanUp,
});
