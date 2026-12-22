// Browser smoke test for the VPC network ACL pages. Needs the API, the web dev server and the
// emulator running. Usage: node scripts/smoke/vpc-security.mjs [screenshot directory]
//
// It creates its own VPC and subnet in 10.180.0.0/16-10.199.0.0/16 through the API, then creates
// a network ACL, edits its rules, moves the subnet in and out and deletes the ACL, all through
// the pages. Clean-up deletes the VPC, which takes its network ACLs along.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 180;
const SECOND_OCTET_COUNT = 20;

const prefix = `lc-vpc-smoke-sec-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, subnetId: null };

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

async function walkNetworkAcl({
  page,
  log,
  openPage,
  screenshot,
  expectText,
  chooseOption,
  confirmDeletion,
}) {
  await openPage('/vpc/network-acls');
  await page.getByRole('heading', { level: 1, name: 'Network ACLs' }).waitFor();
  await screenshot('network-acls');

  await openPage('/vpc/network-acls/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-acl`);
  await chooseOption(/^VPC/, new RegExp(created.vpcId));
  await page.getByRole('button', { name: 'Create network ACL', exact: true }).click();
  await expectText(/Network ACL acl-\w+ was created\./);
  const networkAclId = new URL(page.url()).pathname.split('/').pop();
  log(`Created ${networkAclId}`);

  await page.getByRole('button', { name: 'Edit inbound rules' }).click();
  await page.getByRole('button', { name: 'Add new rule' }).click();
  await chooseOption('Type of rule 1', 'HTTPS (443)');
  await page.getByRole('button', { name: 'Add new rule' }).click();
  await chooseOption('Type of rule 2', 'Custom ICMP - IPv4');
  await page.getByRole('textbox', { name: 'Port range of rule 2' }).fill('8/0');
  await page.getByRole('textbox', { name: 'Rule number of rule 2' }).fill('50');
  await page.getByRole('button', { name: 'Sort by rule number' }).click();
  await screenshot('edit-inbound-rules');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(/The inbound rules of network ACL .* were updated/);
  const rules = page.getByRole('table', { name: 'Inbound rules' });
  await rules.getByText('HTTPS (443)').waitFor();
  await screenshot('network-acl-details');
  log('Saved two inbound rules');

  await page.getByRole('tab', { name: 'Subnet associations' }).click();
  await page.getByRole('button', { name: 'Edit subnet associations' }).click();
  await page.getByRole('checkbox', { name: `Select ${created.subnetId}` }).click();
  await screenshot('edit-subnet-associations');
  await page.getByRole('button', { name: 'Save associations' }).click();
  await expectText(/The subnets of network ACL .* were updated/);
  await page.getByRole('link', { name: created.subnetId }).click();
  await page.getByRole('tab', { name: 'Network ACL' }).click();
  await page
    .getByRole('link', { name: new RegExp(networkAclId) })
    .last()
    .waitFor();
  await screenshot('subnet-network-acl');

  await page.getByRole('button', { name: 'Edit network ACL association' }).click();
  await page.getByRole('button', { name: /^Network ACL ID/ }).click();
  await page.getByRole('option', { name: /Default network ACL/ }).click();
  await screenshot('replace-network-acl');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(/changed the network ACL association/);
  await page.getByRole('tab', { name: 'Route table' }).click();
  await page.getByText('Edit route table association').waitFor();
  await screenshot('subnet-route-table');
  log('Moved the subnet in and out');

  await openPage(`/vpc/network-acls/${networkAclId}`);
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete network ACL' }).click();
  await confirmDeletion();
  await expectText(`Network ACL ${networkAclId} was deleted.`);
}

async function cleanUp() {
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
}

await runSmoke({
  name: 'vpc-security',
  warmUpPaths: ['/vpc/network-acls', '/vpc/network-acls/create'],
  async walk(tools) {
    await createNetwork();
    await walkNetworkAcl(tools);
  },
  cleanUp,
});
