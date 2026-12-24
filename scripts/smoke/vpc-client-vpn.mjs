// Browser smoke test for Client VPN endpoints. Needs the API, the web dev server and the
// emulator running. Usage: node scripts/smoke/vpc-client-vpn.mjs [screenshot directory]
//
// It creates its own VPC with two subnets in 10.240.0.0/16-10.254.0.0/16, a log group and a
// certificate. From the pages it creates one endpoint with the quickstart, uses all of its tabs,
// changes and deletes it, and creates one with the standard setup. Clean-up deletes what is left.
import { deleteCertificate, importCertificate } from './lib/acm-certificate.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 240;
const SECOND_OCTET_COUNT = 15;
const CLIENT_CIDR = '172.20.0.0/22';
const LIST_PATH = '/vpc/client-vpn-endpoints';
const CREATE_LABEL = 'Create Client VPN endpoint';

const prefix = `lc-vpc-smoke-cvpn-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const vpcCidr = `10.${secondOctet}.0.0/16`;
const domainName = `${prefix}.example.com`;
const logGroupName = `/${prefix}`;
const groupName = `${prefix}-clients`;

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, subnetIds: [], certificateArn: null, hasLogGroup: false };
const endpointIds = [];

async function createBackdrop() {
  created.certificateArn = await importCertificate(domainName);
  await api('POST', '/cloudwatch/log-groups', { name: logGroupName });
  created.hasLogGroup = true;
  const vpcResponse = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-vpc`,
    cidrBlock: vpcCidr,
  });
  created.vpcId = (await vpcResponse.json()).vpc.vpcId;
  const subnetResponse = await api('POST', '/vpc/subnets', {
    vpcId: created.vpcId,
    subnets: ['a', 'b'].map((zone, index) => ({
      name: `${prefix}-${zone}`,
      cidrBlock: `10.${secondOctet}.${index + 1}.0/24`,
      availabilityZone: `us-east-1${zone}`,
    })),
  });
  created.subnetIds = (await subnetResponse.json()).subnets.map(({ subnetId }) => subnetId);
  // Delete VPC deletes it too
  await api('POST', '/ec2/security-groups', {
    groupName,
    description: 'Clients',
    vpcId: created.vpcId,
  });
}

/** Submits the create form and returns the ID of the new endpoint. */
async function submitCreate({ page, expectText }) {
  await page.getByRole('button', { name: CREATE_LABEL, exact: true }).click();
  await expectText(/Client VPN endpoint cvpn-endpoint-\w+ was created\./);
  const endpointId = new URL(page.url()).pathname.split('/').pop();
  endpointIds.push(endpointId);
  await page.getByRole('heading', { level: 1, name: endpointId }).waitFor();
  return endpointId;
}

async function openEntryAction({ page }, rowName, menu, action) {
  await page.getByRole('radio', { name: rowName }).check();
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

async function confirm({ page }, label) {
  await page.getByRole('dialog').getByRole('button', { name: label, exact: true }).click();
}

async function walkQuickstart(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`${LIST_PATH}/create`);
  await page.getByRole('radio', { name: /^Quickstart/ }).check();
  await page.getByRole('button', { name: CREATE_LABEL, exact: true }).click();
  await expectText('Select a VPC.');
  await expectText('Choose at least one subnet.');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-quick`);
  await page.getByRole('textbox', { name: /^Client IPv4 CIDR/ }).fill(CLIENT_CIDR);
  await chooseOption(/^VPC Select/, new RegExp(created.vpcId));
  await chooseOption(/^Server certificate ARN/, new RegExp(domainName));
  await page.getByRole('checkbox', { name: /us-east-1a/ }).check();
  await page.getByRole('checkbox', { name: /us-east-1b/ }).check();
  await screenshot('quickstart');
  const endpointId = await submitCreate(tools);
  for (const subnetId of created.subnetIds) {
    await page.getByRole('row', { name: new RegExp(`${subnetId}.*Associated`) }).waitFor();
  }
  await screenshot('endpoint');
  log(`Created ${endpointId} with two target networks`);
  return endpointId;
}

async function walkSecurityGroups(tools, endpointId) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`${LIST_PATH}/${endpointId}?tab=security-groups`);
  await page.getByRole('row', { name: /sg-\w+.*default/ }).waitFor();
  await screenshot('security-groups');
  await page.getByRole('button', { name: 'Apply security groups' }).click();
  await chooseOption(/^Security group IDs/, new RegExp(groupName));
  await page.keyboard.press('Escape');
  await screenshot('apply-security-groups');
  await confirm(tools, 'Apply security groups');
  await expectText(`The security groups were applied to ${endpointId}.`);
  await page.getByRole('row', { name: new RegExp(groupName) }).waitFor();
  log('Applied a second security group');
}

async function walkRules(tools, endpointId) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage(`${LIST_PATH}/${endpointId}?tab=authorization-rules`);
  await page.getByRole('row', { name: new RegExp(`${vpcCidr}.*All users.*Active`) }).waitFor();
  await page.getByRole('button', { name: 'Add authorization rule' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /specific access group/ }).check();
  await confirm(tools, 'Add authorization rule');
  await expectText('Enter the ID of an access group.');
  await dialog.getByRole('textbox', { name: /^Destination network/ }).fill('0.0.0.0/0');
  await dialog.getByRole('textbox', { name: /^Access group ID/ }).fill('developers');
  await dialog.getByRole('textbox', { name: /^Description/ }).fill('Internet for developers');
  await screenshot('add-authorization-rule');
  await confirm(tools, 'Add authorization rule');
  await expectText('The authorization rule 0.0.0.0/0 for developers was added.');
  await page.getByRole('row', { name: /0\.0\.0\.0\/0.*developers.*Active/ }).waitFor();
  await screenshot('authorization-rules');

  await openEntryAction(
    tools,
    'Select 0.0.0.0/0 for developers',
    'Actions for authorization rules',
    'Remove authorization rule',
  );
  await screenshot('remove-authorization-rule');
  await confirm(tools, 'Remove authorization rule');
  await expectText('The authorization rule 0.0.0.0/0 for developers was removed.');
  log('Added and removed an authorization rule');
}

async function walkRoutes(tools, endpointId) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  const [subnetId] = created.subnetIds;
  await openPage(`${LIST_PATH}/${endpointId}?tab=route-table`);
  await page.getByRole('row', { name: new RegExp(`${vpcCidr}.*${subnetId}`) }).waitFor();
  await page.getByRole('button', { name: 'Create route' }).click();
  await page.getByRole('textbox', { name: /^Route destination/ }).fill('0.0.0.0/0');
  await chooseOption(/^Subnet ID for target network association/, new RegExp(subnetId));
  await screenshot('create-route');
  await confirm(tools, 'Create route');
  await expectText(`The route 0.0.0.0/0 to ${subnetId} was created.`);
  await page.getByRole('row', { name: /0\.0\.0\.0\/0.*Active/ }).waitFor();
  await screenshot('routes');

  await openEntryAction(
    tools,
    `Select 0.0.0.0/0 to ${subnetId}`,
    'Actions for routes',
    'Delete route',
  );
  await confirm(tools, 'Delete route');
  await expectText(`The route 0.0.0.0/0 to ${subnetId} was deleted.`);
  log('Created and deleted a route');
}

async function walkModify(tools, endpointId) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`${LIST_PATH}/${endpointId}/modify`);
  await page.getByRole('checkbox', { name: /^Enable log details/ }).check();
  await chooseOption(/^CloudWatch Logs log group name/, logGroupName);
  await page.getByRole('textbox', { name: /^DNS server 1/ }).fill('10.0.0.2');
  await page.getByRole('checkbox', { name: /^Enable split-tunnel/ }).check();
  await page.getByRole('radio', { name: '1194' }).check();
  await page.getByRole('checkbox', { name: /^Enable client login banner/ }).check();
  await page.getByRole('textbox', { name: /^Client login banner text/ }).fill('Staff only');
  await screenshot('modify');
  await page.getByRole('button', { name: 'Modify Client VPN endpoint' }).click();
  await expectText(`Client VPN endpoint ${endpointId} was modified.`);
  await page.getByRole('link', { name: logGroupName }).waitFor();
  await expectText('Staff only');
  await screenshot('modified');
  log('Changed the settings');
}

async function walkDownload(tools) {
  const { page, log } = tools;
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download client configuration' }).click(),
  ]);
  if (download.suggestedFilename() !== 'downloaded-client-config.ovpn') {
    throw new Error(`The configuration was saved as ${download.suggestedFilename()}.`);
  }
  log('Downloaded the client configuration');
}

async function walkRemoval(tools, endpointId) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  await openPage(`${LIST_PATH}/${endpointId}`);
  for (const subnetId of created.subnetIds) {
    const row = page.getByRole('row', { name: new RegExp(subnetId) });
    await row.getByRole('radio').check();
    await page.getByRole('button', { name: 'Actions for target network associations' }).click();
    await page.getByRole('menuitem', { name: 'Disassociate target network' }).click();
    await screenshot('disassociate');
    await confirm(tools, 'Disassociate target network');
    await expectText(`Subnet ${subnetId} was disassociated from ${endpointId}.`);
    await row.waitFor({ state: 'detached' });
  }
  await openPage(LIST_PATH);
  await page.getByRole('searchbox').fill(endpointId);
  await page.getByRole('row', { name: new RegExp(`${endpointId}.*Pending associate`) }).waitFor();
  await screenshot('endpoints');
  await openEntryAction(tools, `Select ${endpointId}`, /^Actions$/, 'Delete Client VPN endpoint');
  await confirmDeletion();
  await expectText(`Client VPN endpoint ${endpointId} was deleted.`);
  log('Disassociated the target networks and deleted the endpoint');
}

async function walkStandard(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion } = tools;
  await openPage(`${LIST_PATH}/create`);
  await page.getByRole('button', { name: CREATE_LABEL, exact: true }).click();
  await expectText('Select a client certificate.');
  await screenshot('standard-errors');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-standard`);
  await page.getByRole('textbox', { name: /^Client IPv4 CIDR/ }).fill(CLIENT_CIDR);
  await chooseOption(/^Server certificate ARN/, new RegExp(domainName));
  await chooseOption(/^Client certificate ARN/, new RegExp(domainName));
  await page.getByRole('radio', { name: 'TCP' }).check();
  await chooseOption(/^VPC ID/, new RegExp(created.vpcId));
  await chooseOption(/^Session timeout hours/, '8');
  await page.getByRole('checkbox', { name: /^Client Route Enforcement/ }).check();
  await screenshot('standard');
  const endpointId = await submitCreate(tools);
  await page.getByText('No target network associations').waitFor();
  await screenshot('standard-endpoint');
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Delete Client VPN endpoint' }).click();
  await confirmDeletion();
  await expectText(`Client VPN endpoint ${endpointId} was deleted.`);
  log('Created an endpoint with the standard setup and deleted it');
}

async function removeEndpoint(endpointId) {
  const path = `/vpc/client-vpn-endpoints/${endpointId}`;
  const response = await api('GET', path);
  if (!response.ok || (await response.json()).clientVpnEndpoint.state === 'deleting') return;
  const { targetNetworks } = await (await api('GET', `${path}/target-networks`)).json();
  for (const { associationId } of targetNetworks) {
    await api('DELETE', `${path}/target-networks/${associationId}`);
  }
  await api('DELETE', path);
}

async function cleanUp() {
  for (const endpointId of endpointIds) await removeEndpoint(endpointId);
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
  if (created.hasLogGroup) {
    await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
  }
  if (created.certificateArn) await deleteCertificate(created.certificateArn);
}

await runSmoke({
  name: 'vpc-client-vpn',
  warmUpPaths: [LIST_PATH, `${LIST_PATH}/create`],
  walk: async (tools) => {
    await createBackdrop();
    const endpointId = await walkQuickstart(tools);
    await walkSecurityGroups(tools, endpointId);
    await walkRules(tools, endpointId);
    await walkRoutes(tools, endpointId);
    await walkModify(tools, endpointId);
    await walkDownload(tools);
    await walkRemoval(tools, endpointId);
    await walkStandard(tools);
  },
  cleanUp,
});
