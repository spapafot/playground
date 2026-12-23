// Browser smoke test for egress-only internet gateways and VPC peering connections. Needs the
// API, the web dev server and the emulator running.
// Usage: node scripts/smoke/vpc-peering.mjs [screenshot directory]
//
// It creates two VPCs in 10.150.0.0/16-10.169.0.0/16 through the API. From the pages it creates
// and deletes an egress-only internet gateway, then requests, accepts, configures and deletes a
// peering connection. Clean-up deletes the VPCs, which takes what is left in them along.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 150;
const PAIR_COUNT = 10;

const prefix = `lc-vpc-smoke-peer-${uniqueSuffix()}`;
const requesterOctet = FIRST_SECOND_OCTET + 2 * Math.floor(Math.random() * PAIR_COUNT);

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { requesterVpcId: null, accepterVpcId: null };

async function createVpc(label, secondOctet) {
  const response = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-${label}`,
    cidrBlock: `10.${secondOctet}.0.0/16`,
  });
  const { vpcId } = (await response.json()).vpc;
  await api('PATCH', `/vpc/vpcs/${vpcId}/settings`, { dnsHostnames: true });
  return vpcId;
}

async function walkEgressOnlyGateway(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion } = tools;
  await openPage('/vpc/egress-only-internet-gateways');
  await screenshot('egress-only-gateways');
  await openPage('/vpc/egress-only-internet-gateways/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-eigw`);
  await chooseOption(/^VPC/, new RegExp(created.requesterVpcId));
  await screenshot('create-egress-only-gateway');
  await page
    .getByRole('button', { name: 'Create egress-only internet gateway', exact: true })
    .click();
  await expectText(/Egress-only internet gateway eigw-\w+ was created\./);
  await expectText('Attached');
  await screenshot('egress-only-gateway-details');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete egress-only internet gateway' }).click();
  await confirmDeletion();
  await expectText(/Egress-only internet gateway eigw-\w+ was deleted\./);
  log('Created and deleted an egress-only internet gateway');
}

async function walkPeeringConnection(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage('/vpc/peering-connections/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-pcx`);
  await chooseOption(/^VPC ID \(Requester\)/, new RegExp(created.requesterVpcId));
  await chooseOption(/^VPC ID \(Accepter\)/, new RegExp(created.accepterVpcId));
  await screenshot('create-peering-connection');
  await page.getByRole('button', { name: 'Create peering connection', exact: true }).click();
  await expectText(/Peering connection pcx-\w+ was created\./);
  await expectText('Pending acceptance');
  const peeringConnectionId = new URL(page.url()).pathname.split('/').pop();

  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Accept request' }).click();
  await screenshot('accept-request');
  await page.getByRole('dialog').getByRole('button', { name: 'Accept request' }).click();
  await expectText(`Peering connection ${peeringConnectionId} is active.`);
  await page.getByText('Active', { exact: true }).first().waitFor();
  log(`Accepted ${peeringConnectionId}`);

  await page.getByRole('button', { name: 'Edit DNS settings' }).click();
  await page.getByRole('checkbox', { name: /^Requester DNS resolution/ }).check();
  await screenshot('edit-dns-settings');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(/DNS settings of peering connection .* were updated/);
  await page.getByText('Enabled', { exact: true }).waitFor();
  await screenshot('peering-connection-details');
  await page.getByRole('tab', { name: 'Route tables' }).click();
  await expectText('No route tables');
  await screenshot('peering-route-tables');

  await openPage('/vpc/peering-connections');
  // Deleted connections stay listed for a while and can fill the first page
  await page.getByRole('searchbox').fill(peeringConnectionId);
  await page.getByRole('radio', { name: `Select ${peeringConnectionId}` }).check();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete peering connection' }).click();
  await page.getByRole('checkbox', { name: /^Delete related route table entries/ }).check();
  await screenshot('delete-peering-connection');
  await tools.confirmDeletion();
  await expectText(`Peering connection ${peeringConnectionId} was deleted.`);
  await page.waitForLoadState('networkidle');
  await screenshot('peering-connection-deleted');
  log(`Deleted ${peeringConnectionId}`);
}

async function cleanUp() {
  for (const vpcId of [created.requesterVpcId, created.accepterVpcId]) {
    if (vpcId) await api('DELETE', `/vpc/vpcs/${vpcId}`);
  }
}

await runSmoke({
  name: 'vpc-peering',
  warmUpPaths: ['/vpc/egress-only-internet-gateways', '/vpc/peering-connections/create'],
  async walk(tools) {
    created.requesterVpcId = await createVpc('requester', requesterOctet);
    created.accepterVpcId = await createVpc('accepter', requesterOctet + 1);
    await walkEgressOnlyGateway(tools);
    await walkPeeringConnection(tools);
  },
  cleanUp,
});
