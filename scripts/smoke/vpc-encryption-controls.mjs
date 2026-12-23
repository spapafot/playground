// Browser smoke test for the VPC encryption controls. Needs the API, the web dev server and the
// emulator running.
// Usage: node scripts/smoke/vpc-encryption-controls.mjs [screenshot directory]
//
// It creates a VPC in 10.180.0.0/16-10.189.0.0/16 through the API. From the pages it creates an
// encryption control for it, enforces it with an exclusion, renames the VPC in the list,
// filters the lists by the VPC and deletes the control. Clean-up deletes the
// VPC, which takes a control that is left with it.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 180;
const VPC_COUNT = 10;
const LIST_PATH = '/vpc/vpcs/encryption-controls';

const prefix = `lc-vpc-smoke-enc-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * VPC_COUNT);
const created = { vpcId: null };

async function runAction(page, name) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name }).click();
}

async function walk(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  const response = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-vpc`,
    cidrBlock: `10.${secondOctet}.0.0/16`,
  });
  created.vpcId = (await response.json()).vpc.vpcId;

  await openPage(`/vpc/vpcs/${created.vpcId}`);
  await page.getByText(`10.${secondOctet}.0.0/16`).first().waitFor();
  await runAction(page, 'Create encryption control');
  await page.getByPlaceholder('my-encryption-control-01').fill(`${prefix}-vec`);
  await screenshot('create-encryption-control');
  await page.getByRole('button', { name: 'Create encryption control', exact: true }).click();
  await expectText(/Encryption control vec-\w+ was created\./);
  const controlId = new URL(page.url()).pathname.split('/').pop();
  await expectText('Available');
  log(`Created ${controlId}`);

  await runAction(page, 'Modify encryption control');
  await page.getByRole('radio', { name: /Enforce mode/ }).check();
  await page.getByRole('checkbox', { name: /NAT gateway/ }).check();
  await screenshot('modify-encryption-control');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Encryption control ${controlId} was updated.`);
  await page.getByRole('row', { name: /NAT gateway.*Enabled/ }).waitFor();
  await screenshot('encryption-control-details');
  await page.getByRole('tab', { name: 'Blocking resources' }).click();
  await expectText('No blocking resources');
  log(`Enforced ${controlId}`);

  await openPage('/vpc/vpcs');
  await page.getByRole('link', { name: controlId }).waitFor();
  await screenshot('your-vpcs');
  await page.getByRole('button', { name: `Edit Name of ${created.vpcId}` }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-renamed`);
  await screenshot('your-vpcs-edit-name');
  await page.getByRole('button', { name: 'Save Name' }).click();
  await expectText(`${prefix}-renamed`);

  await page.getByRole('button', { name: /^Filter by VPC/ }).click();
  await page.getByRole('option', { name: new RegExp(created.vpcId) }).click();
  await expectText(`Filtered by the VPC ${created.vpcId}.`);
  await screenshot('your-vpcs-filtered');
  await page.getByRole('link', { name: 'Subnets', exact: true }).click();
  await expectText('No subnets');
  await page.getByRole('button', { name: 'Show all VPCs' }).click();
  await page.getByText('No subnets').waitFor({ state: 'detached' });
  await openPage('/vpc/vpcs');
  await page.getByRole('tab', { name: 'VPC encryption controls' }).click();
  await page.waitForURL(`**${LIST_PATH}`);
  await page.getByRole('radio', { name: `Select ${controlId}` }).check();
  await screenshot('encryption-controls');
  await runAction(page, 'Delete encryption control');
  await screenshot('delete-encryption-control');
  await confirmDeletion();
  await expectText(`Encryption control ${controlId} was deleted.`);
  await page.getByRole('link', { name: controlId }).waitFor({ state: 'detached' });
  log(`Deleted ${controlId}`);
}

async function cleanUp() {
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
}

await runSmoke({
  name: 'vpc-encryption-controls',
  warmUpPaths: [LIST_PATH, `${LIST_PATH}/create`],
  walk,
  cleanUp,
});
