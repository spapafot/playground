// Browser smoke test for the CIDR pages of VPCs and subnets, and for IPv6 in Create subnet and
// "VPC and more". Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/vpc-cidrs.mjs [screenshot directory]
//
// It creates two VPCs in 10.160.0.0/16-10.179.0.0/16, one through the API and one through
// "VPC and more". Clean-up deletes both with everything in them.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 160;
// The run also takes the next block, as the secondary one
const SECOND_OCTET_COUNT = 18;

const prefix = `lc-vpc-smoke-cidr-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const primaryCidr = `10.${secondOctet}.0.0/16`;
const secondaryCidr = `10.${secondOctet + 1}.0.0/16`;

const createdVpcIds = new Set();

async function walkVpcCidrs({ page, log, openPage, screenshot, expectText }) {
  const response = await api('POST', '/vpc/vpcs', { name: prefix, cidrBlock: primaryCidr });
  const { vpcId } = (await response.json()).vpc;
  createdVpcIds.add(vpcId);

  await openPage(`/vpc/vpcs/${vpcId}?tab=cidrs`);
  await page.getByRole('button', { name: 'Edit CIDRs' }).click();
  await page.getByRole('button', { name: 'Add new IPv4 CIDR' }).click();
  await page.getByRole('textbox', { name: 'IPv4 CIDR block' }).fill(secondaryCidr);
  await screenshot('add-ipv4-cidr');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(`IPv4 CIDR block ${secondaryCidr} was added to ${vpcId}.`);
  await page.getByRole('button', { name: 'Add new IPv6 CIDR' }).click();
  await expectText(/IPv6 CIDR block .* was added/);
  await page.getByRole('table', { name: 'IPv6 CIDRs' }).getByText('Associated').waitFor();
  await screenshot('edit-cidrs');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('tab', { name: 'CIDRs' }).waitFor();
  await screenshot('cidrs-tab');
  log(`Added a secondary block and an IPv6 block to ${vpcId}`);
  return vpcId;
}

async function walkSubnets({ page, log, openPage, screenshot, expectText, chooseOption }, vpcId) {
  await openPage(`/vpc/subnets/create?vpcId=${vpcId}`);
  await page.getByRole('textbox', { name: 'Subnet 1 name' }).fill(`${prefix}-dual`);
  await chooseOption(/Subnet 1 IPv4 VPC CIDR block/, secondaryCidr);
  await page
    .getByRole('textbox', { name: 'Subnet 1 IPv4 subnet CIDR block' })
    .fill(`10.${secondOctet + 1}.1.0/24`);
  await chooseOption(/Subnet 1 IPv6 VPC CIDR block/, /::\/56$/);
  await screenshot('create-subnet-ipv6');
  await page.getByRole('button', { name: 'Create subnet', exact: true }).click();
  await expectText(/successfully created 1 subnet/);
  await screenshot('subnets-with-ipv6');
  await page.getByRole('link', { name: /^subnet-/ }).click();
  const subnetPath = new URL(page.url()).pathname;
  log('Created a subnet in the secondary block with an IPv6 block');

  await openPage(`${subnetPath}/edit-settings`);
  await page.getByRole('checkbox', { name: 'Enable auto-assign IPv6 address' }).click();
  await screenshot('edit-subnet-settings-ipv6');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(/successfully modified the settings/);

  await page.getByRole('tab', { name: 'CIDR reservations' }).click();
  await page.getByRole('button', { name: 'Edit CIDR reservations' }).click();
  await page.getByRole('button', { name: 'Add IPv4 CIDR reservation' }).click();
  await page.getByRole('textbox', { name: 'CIDR block' }).fill(`10.${secondOctet + 1}.1.16/28`);
  await page.getByRole('textbox', { name: 'Description - optional' }).fill('Pods');
  await screenshot('add-cidr-reservation');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(/CIDR reservation .* was created/);
  await page.getByRole('button', { name: /^Remove 10\./ }).click();
  await expectText(/CIDR reservation .* was removed/);
  log('Reserved and released addresses');

  await openPage(`${subnetPath}/edit-ipv6-cidrs`);
  await page.getByRole('button', { name: /^Remove 2600:/ }).click();
  await expectText(/was removed from the subnet/);
  await page.getByRole('button', { name: 'Add IPv6 CIDR' }).click();
  await page.getByRole('button', { name: 'Next IPv6 address' }).click();
  await screenshot('edit-ipv6-cidrs');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(/IPv6 CIDR block .* was added to subnet-/);
  log('Changed the IPv6 block of the subnet');
}

async function walkVpcAndMore({ page, log, openPage, screenshot }) {
  await openPage('/vpc/vpcs/create?mode=more');
  await page.getByRole('textbox', { name: 'Name tag auto-generation value' }).fill(prefix);
  await page.getByRole('radio', { name: 'Amazon-provided IPv6 CIDR block' }).click();
  await page
    .getByRole('toolbar', { name: 'Egress-only internet gateway' })
    .getByRole('button', { name: 'Yes' })
    .click();
  await screenshot('vpc-and-more-ipv6');
  await page.getByRole('button', { name: 'Create VPC', exact: true }).click();
  await page.getByRole('button', { name: 'View VPC' }).waitFor();
  await screenshot('vpc-and-more-workflow');
  await page.getByRole('button', { name: 'View VPC' }).click();
  await page.waitForURL(/\/vpc\/vpcs\/vpc-/);
  createdVpcIds.add(new URL(page.url()).pathname.split('/').pop());
  await page.getByText(`${prefix}-eigw`).first().waitFor();
  await screenshot('resource-map-ipv6');
  log('Created "VPC and more" with IPv6');
}

async function cleanUp() {
  for (const vpcId of createdVpcIds) await api('DELETE', `/vpc/vpcs/${vpcId}`);
}

await runSmoke({
  name: 'vpc-cidrs',
  warmUpPaths: ['/vpc/vpcs', '/vpc/subnets/create', '/vpc/vpcs/create?mode=more'],
  async walk(tools) {
    const vpcId = await walkVpcCidrs(tools);
    await walkSubnets(tools, vpcId);
    await walkVpcAndMore(tools);
  },
  cleanUp,
});
