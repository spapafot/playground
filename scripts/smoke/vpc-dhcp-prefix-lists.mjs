// Browser smoke test for DHCP option sets and managed prefix lists. Needs the API, the web dev
// server and the emulator running.
// Usage: node scripts/smoke/vpc-dhcp-prefix-lists.mjs [screenshot directory]
//
// It creates a VPC in 10.170.0.0/16-10.179.0.0/16 through the API. From the pages it creates a
// DHCP option set, puts it on the VPC, takes it off and deletes it, then creates, modifies,
// resizes, restores and deletes a prefix list. Clean-up deletes what a failed walk left.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 170;
const VPC_COUNT = 10;

const prefix = `lc-vpc-smoke-dhcp-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * VPC_COUNT);

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, dhcpOptionsId: null, prefixListId: null };

function idFromAddress(page) {
  return new URL(page.url()).pathname.split('/').pop();
}

async function runAction(page, name) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name }).click();
}

async function selectDhcpOptionSet(tools, option, screenshotName) {
  const { page, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`/vpc/vpcs/${created.vpcId}/edit-settings`);
  await chooseOption(/^DHCP option set/, option);
  await screenshot(screenshotName);
  await page.getByRole('button', { name: 'Save' }).click();
  await expectText(`You have successfully modified the settings for ${created.vpcId}.`);
}

async function walkDhcpOptionSet(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion } = tools;
  await openPage('/vpc/dhcp-option-sets');
  await screenshot('dhcp-option-sets');
  await openPage('/vpc/dhcp-option-sets/create');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(`${prefix}-dopt`);
  await page.getByRole('textbox', { name: 'Domain name', exact: true }).fill('smoke.example.com');
  await page
    .getByRole('textbox', { name: 'Domain name servers' })
    .fill('10.0.0.2, AmazonProvidedDNS');
  await chooseOption(/^NetBIOS node type/, '2 - Point-to-point');
  await screenshot('create-dhcp-option-set');
  await page.getByRole('button', { name: 'Create DHCP option set', exact: true }).click();
  await expectText(/DHCP option set dopt-\w+ was created\./);
  created.dhcpOptionsId = idFromAddress(page);
  await screenshot('dhcp-option-set-details');

  await selectDhcpOptionSet(tools, new RegExp(created.dhcpOptionsId), 'edit-vpc-dhcp');
  await page.getByRole('link', { name: created.dhcpOptionsId }).waitFor();
  log(`Put ${created.dhcpOptionsId} on ${created.vpcId}`);
  await selectDhcpOptionSet(tools, 'No DHCP option set', 'edit-vpc-no-dhcp');
  await page.getByText('No DHCP option set', { exact: true }).waitFor();

  await openPage(`/vpc/dhcp-option-sets/${created.dhcpOptionsId}`);
  await runAction(page, 'Delete DHCP option set');
  await confirmDeletion();
  await expectText(`DHCP option set ${created.dhcpOptionsId} was deleted.`);
  log(`Deleted ${created.dhcpOptionsId}`);
  created.dhcpOptionsId = null;
}

async function walkPrefixList(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion } = tools;
  await openPage('/vpc/managed-prefix-lists/create');
  await page.getByRole('textbox', { name: 'Prefix list name' }).fill(`${prefix}-pl`);
  await page.getByRole('button', { name: 'Add new entry' }).click();
  await page.getByRole('textbox', { name: 'CIDR block of entry 1' }).fill('10.0.0.0/16');
  await page.getByRole('textbox', { name: 'Description of entry 1' }).fill('first office');
  await screenshot('create-prefix-list');
  await page.getByRole('button', { name: 'Create prefix list', exact: true }).click();
  await expectText(/Prefix list pl-\w+ was created\./);
  created.prefixListId = idFromAddress(page);
  await expectText('first office');

  await page.getByRole('button', { name: 'Modify prefix list' }).click();
  await page.getByRole('button', { name: 'Add new entry' }).click();
  await page.getByRole('textbox', { name: 'CIDR block of entry 2' }).fill('10.1.0.0/16');
  await screenshot('modify-prefix-list');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Prefix list ${created.prefixListId} was updated.`);
  await expectText('10.1.0.0/16');
  await screenshot('prefix-list-details');
  log(`Modified ${created.prefixListId}`);

  await runAction(page, 'Restore prefix list');
  await chooseOption(/^Prefix list version/, 'Version 1');
  await expectText('first office');
  await screenshot('restore-prefix-list');
  await page.getByRole('button', { name: 'Restore prefix list', exact: true }).click();
  await expectText(`Prefix list ${created.prefixListId} has the entries of version 1 again.`);
  await page.getByRole('button', { name: /^Version.*Version 3 \(current\)/ }).waitFor();

  await page.getByRole('tab', { name: 'Associations' }).click();
  await expectText('No associations');
  await openPage('/vpc/managed-prefix-lists');
  await screenshot('prefix-lists');
  // The lists of AWS fill the first page
  await page.getByRole('searchbox').fill(created.prefixListId);
  await page.getByRole('radio', { name: `Select ${created.prefixListId}` }).check();
  await runAction(page, 'Resize prefix list');
  await page.getByRole('dialog').getByRole('textbox', { name: 'Max entries' }).fill('20');
  await screenshot('resize-prefix-list');
  await page.getByRole('dialog').getByRole('button', { name: 'Resize' }).click();
  await expectText(`Prefix list ${created.prefixListId} takes up to 20 entries now.`);

  await runAction(page, 'Delete prefix list');
  await confirmDeletion();
  await expectText(`Prefix list ${created.prefixListId} was deleted.`);
  await page.waitForLoadState('networkidle');
  await screenshot('prefix-list-deleted');
  log(`Deleted ${created.prefixListId}`);
  created.prefixListId = null;
}

async function cleanUp() {
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
  if (created.dhcpOptionsId) await api('DELETE', `/vpc/dhcp-option-sets/${created.dhcpOptionsId}`);
  if (created.prefixListId) {
    await api('DELETE', `/vpc/managed-prefix-lists/${created.prefixListId}`);
  }
}

await runSmoke({
  name: 'vpc-dhcp-prefix-lists',
  warmUpPaths: ['/vpc/dhcp-option-sets', '/vpc/managed-prefix-lists/create'],
  async walk(tools) {
    const response = await api('POST', '/vpc/vpcs', {
      name: `${prefix}-vpc`,
      cidrBlock: `10.${secondOctet}.0.0/16`,
    });
    created.vpcId = (await response.json()).vpc.vpcId;
    await walkDhcpOptionSet(tools);
    await walkPrefixList(tools);
  },
  cleanUp,
});
