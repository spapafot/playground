// Browser smoke test for VPC endpoints. Needs the API, the web dev server and the emulator
// running. Usage: node scripts/smoke/vpc-endpoints.mjs [screenshot directory]
//
// It creates its own VPC and subnets in 10.220.0.0/16-10.239.0.0/16 through the API. From the
// forms it creates a gateway endpoint for S3, an interface endpoint for SQS and an EC2 Instance
// Connect Endpoint, changes a setting of each and deletes them. Clean-up deletes what is left.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 220;
const SECOND_OCTET_COUNT = 20;

const prefix = `lc-vpc-smoke-ep-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, subnetIds: [], endpointIds: [] };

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
}

/** Submits the open create form and returns the new endpoint's ID. */
async function submitEndpoint({ page, expectText }) {
  await page.getByRole('button', { name: 'Create endpoint', exact: true }).click();
  await expectText(/Endpoint (vpce|eice)-\w+ was created\./);
  const endpointId = new URL(page.url()).pathname.split('/').pop();
  created.endpointIds.push(endpointId);
  return endpointId;
}

async function openCreateForm({ page, openPage, chooseOption }, name) {
  await openPage('/vpc/endpoints/create');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(`${prefix}-${name}`);
  await chooseOption(/^VPC/, new RegExp(created.vpcId));
}

async function chooseService({ page }, search, label) {
  await page.getByRole('searchbox', { name: 'Find services' }).fill(search);
  await page.getByRole('radio', { name: label }).check();
}

async function deleteEndpoint({ page, expectText, confirmDeletion }, endpointId) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete VPC endpoint' }).click();
  await confirmDeletion();
  await expectText(`Endpoint ${endpointId} was deleted.`);
}

async function walkGatewayEndpoint(tools) {
  const { page, log, screenshot, expectText } = tools;
  await openCreateForm(tools, 's3');
  await screenshot('create-endpoint');
  await chooseService(tools, '.s3', 'Select com.amazonaws.us-east-1.s3 (Gateway)');
  await page.getByRole('checkbox', { name: /^Select rtb-/ }).check();
  await screenshot('create-gateway-endpoint');
  const endpointId = await submitEndpoint(tools);
  await page.getByRole('table').getByRole('link', { name: /^rtb-/ }).waitFor();
  await screenshot('gateway-endpoint');

  await page.getByRole('button', { name: 'Manage route tables' }).click();
  await page.getByRole('checkbox', { name: /^Select rtb-/ }).uncheck();
  await screenshot('manage-route-tables');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`The route tables of endpoint ${endpointId} were updated.`);
  await expectText('No route tables');

  await page.getByRole('tab', { name: 'Policy' }).click();
  await screenshot('policy');
  await page.getByRole('button', { name: 'Manage policy' }).click();
  await page.getByRole('radio', { name: /^Custom/ }).check();
  await screenshot('manage-policy');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`The policy settings of endpoint ${endpointId} were updated.`);
  await deleteEndpoint(tools, endpointId);
  log('Created, changed and deleted a gateway endpoint');
}

async function walkInterfaceEndpoint(tools) {
  const { page, log, screenshot, expectText } = tools;
  await openCreateForm(tools, 'sqs');
  await chooseService(tools, '.sqs', 'Select com.amazonaws.us-east-1.sqs (Interface)');
  await page.getByRole('checkbox', { name: 'Select us-east-1a' }).check();
  await page
    .getByRole('textbox', { name: 'IPv4 address in us-east-1a' })
    .fill(`10.${secondOctet}.1.20`);
  await screenshot('create-interface-endpoint');
  const endpointId = await submitEndpoint(tools);
  await page.getByText('Available', { exact: true }).waitFor();
  await expectText(`10.${secondOctet}.1.20`);
  await screenshot('interface-endpoint');

  await page.getByRole('button', { name: 'Manage subnets' }).click();
  await page.getByRole('checkbox', { name: 'Select us-east-1b' }).check();
  await screenshot('manage-subnets');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`The subnets of endpoint ${endpointId} were updated.`);
  await page.getByRole('table').getByRole('link', { name: created.subnetIds[1] }).waitFor();
  await screenshot('interface-endpoint-two-subnets');

  await page.getByRole('tab', { name: 'Security groups' }).click();
  await screenshot('security-groups');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Modify private DNS name' }).click();
  await page.getByRole('checkbox', { name: 'Enable for this endpoint' }).uncheck();
  await screenshot('private-dns');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`The private DNS name of endpoint ${endpointId} was turned off.`);
  log('Created an interface endpoint and changed its subnets and DNS setting');
  return endpointId;
}

async function walkInstanceConnectEndpoint(tools) {
  const { page, log, screenshot, expectText, chooseOption } = tools;
  await openCreateForm(tools, 'ssh');
  await page.getByRole('radio', { name: /^EC2 Instance Connect Endpoint/ }).check();
  await chooseOption(/^Subnet/, new RegExp(created.subnetIds[0]));
  await screenshot('create-instance-connect-endpoint');
  const endpointId = await submitEndpoint(tools);
  await page.getByText('Create complete', { exact: true }).waitFor();
  await screenshot('instance-connect-endpoint');

  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Modify client IP preservation' }).click();
  await page.getByRole('checkbox', { name: 'Preserve Client IP' }).check();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`The client IP preservation of endpoint ${endpointId} was turned on.`);
  log('Created an Instance Connect endpoint and changed its setting');
}

async function walkList({ page, openPage, screenshot, expectText, confirmDeletion }, endpointId) {
  await openPage(`/vpc/vpcs/${created.vpcId}`);
  await screenshot('vpc-with-endpoints');
  await openPage('/vpc/endpoints');
  // Deleted Instance Connect endpoints stay in the list, so the row can be on a later page
  await page.getByRole('searchbox', { name: 'Find endpoints' }).fill(endpointId);
  await page.getByRole('radio', { name: `Select ${endpointId}` }).check();
  await screenshot('endpoints');
  await page.getByRole('button', { name: 'Actions' }).click();
  await screenshot('endpoint-actions');
  await page.getByRole('menuitem', { name: 'Delete VPC endpoint' }).click();
  await confirmDeletion();
  await expectText(`Endpoint ${endpointId} was deleted.`);
  await page.getByRole('radio', { name: `Select ${endpointId}` }).waitFor({ state: 'detached' });
  await screenshot('endpoint-deleted');
}

async function cleanUp() {
  for (const endpointId of created.endpointIds) {
    const response = await api('GET', `/vpc/endpoints/${endpointId}`);
    if (!response.ok) continue;
    const { endpoint } = await response.json();
    if (!endpoint.state?.startsWith('delete')) {
      await api('DELETE', `/vpc/endpoints/${endpointId}`);
    }
  }
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
}

await runSmoke({
  name: 'vpc-endpoints',
  warmUpPaths: ['/vpc/endpoints', '/vpc/endpoints/create'],
  async walk(tools) {
    await createNetwork();
    await walkGatewayEndpoint(tools);
    const interfaceEndpointId = await walkInterfaceEndpoint(tools);
    await walkInstanceConnectEndpoint(tools);
    await walkList(tools, interfaceEndpointId);
  },
  cleanUp,
});
