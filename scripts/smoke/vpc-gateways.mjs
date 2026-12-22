// Browser smoke test for the VPC gateway pages: NAT gateways. Needs the API, the web dev server
// and the emulator running. Usage: node scripts/smoke/vpc-gateways.mjs [screenshot directory]
//
// It creates its own VPC and subnet in 10.200.0.0/16-10.219.0.0/16 through the API, creates a NAT
// gateway with an Elastic IP from the form, adds and removes a secondary address and deletes the
// gateway through the pages. Clean-up deletes the VPC and releases every address it allocated.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 200;
const SECOND_OCTET_COUNT = 20;

const prefix = `lc-vpc-smoke-gw-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const natName = `${prefix}-nat`;

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, subnetId: null, allocationIds: [] };

/** Remembers the addresses the forms allocate: clean-up releases those and no others. */
function recordAllocatedAddresses(page) {
  page.on('response', async (response) => {
    const isAllocation =
      response.request().method() === 'POST' && response.url().endsWith('/api/ec2/elastic-ips');
    if (!isAllocation || !response.ok()) return;
    const { address } = await response.json();
    created.allocationIds.push(address.allocationId);
  });
}

async function createNetwork() {
  const vpcResponse = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-vpc`,
    cidrBlock: `10.${secondOctet}.0.0/16`,
  });
  created.vpcId = (await vpcResponse.json()).vpc.vpcId;
  const subnetResponse = await api('POST', '/vpc/subnets', {
    vpcId: created.vpcId,
    subnets: [{ name: `${prefix}-subnet`, cidrBlock: `10.${secondOctet}.1.0/24` }],
  });
  created.subnetId = (await subnetResponse.json()).subnets[0].subnetId;
}

async function walkNatGateway({
  page,
  log,
  openPage,
  screenshot,
  expectText,
  chooseOption,
  confirmDeletion,
}) {
  await openPage('/vpc/nat-gateways');
  await page.getByRole('heading', { level: 1, name: 'NAT gateways' }).waitFor();
  await screenshot('nat-gateways');

  await openPage('/vpc/nat-gateways/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(natName);
  await chooseOption(/^Subnet/, new RegExp(created.subnetId));
  await page.getByRole('button', { name: 'Allocate Elastic IP' }).first().click();
  await expectText(/Elastic IP address .* allocated\./);
  await screenshot('create-nat-gateway');
  await page.getByRole('button', { name: 'Create NAT gateway', exact: true }).click();
  await expectText(/NAT gateway nat-\w+ was created\./);
  await page.getByText('Available', { exact: true }).waitFor();
  await screenshot('nat-gateway-details');
  const natGatewayId = new URL(page.url()).pathname.split('/').pop();
  log(`Created ${natGatewayId}`);

  await page.getByRole('button', { name: 'Edit secondary IP address associations' }).click();
  await page.getByRole('button', { name: 'Allocate Elastic IP' }).click();
  await expectText(/Elastic IP address .* allocated\./);
  await screenshot('add-secondary-address');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(/secondary addresses of NAT gateway .* were updated/);
  await page.getByRole('table').getByText('Succeeded').waitFor();
  await screenshot('secondary-address');

  await page.getByRole('button', { name: 'Edit secondary IP address associations' }).click();
  await page.getByRole('button', { name: /^Remove / }).click();
  await page.getByRole('textbox', { name: 'Maximum drain duration' }).fill('1');
  await screenshot('remove-secondary-address');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText('No secondary IPv4 addresses');
  log('Added and removed a secondary address');

  await page.getByRole('tab', { name: 'Monitoring' }).click();
  await page.getByRole('region', { name: 'Active connection count' }).waitFor();
  await page.waitForLoadState('networkidle');
  await screenshot('nat-gateway-monitoring');

  await openPage(`/vpc/vpcs/${created.vpcId}`);
  await page.getByRole('link', { name: `Open ${natGatewayId}` }).click();
  await page.getByRole('heading', { level: 1, name: natGatewayId }).waitFor();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete NAT gateway' }).click();
  await screenshot('delete-nat-gateway');
  await confirmDeletion();
  await expectText(`NAT gateway ${natGatewayId} was deleted.`);
  await screenshot('nat-gateway-deleted');
}

async function cleanUp() {
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
  for (const allocationId of created.allocationIds) {
    await api('DELETE', `/ec2/elastic-ips/${allocationId}`);
  }
}

await runSmoke({
  name: 'vpc-gateways',
  warmUpPaths: ['/vpc/nat-gateways', '/vpc/nat-gateways/create'],
  async walk(tools) {
    recordAllocatedAddresses(tools.page);
    await createNetwork();
    await walkNatGateway(tools);
  },
  cleanUp,
});
