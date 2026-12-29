// Browser smoke test for the transit gateway pages of the VPC console. Needs the API, the web dev
// server and the emulator running.
// Usage: node scripts/smoke/vpc-transit-gateways.mjs [screenshot directory]
//
// It creates a VPC in 10.200.0.0/16-10.209.0.0/16 with a subnet and a managed prefix list through
// the API, and a bucket. From the pages it creates a transit gateway and a flow log for it,
// attaches the VPC, and runs a route table with an association, a propagation, a static route and a
// prefix list reference. It connects a VPN to the gateway, changes the gateway and the attachment,
// and deletes everything.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 200;
const OCTET_COUNT = 10;
const MAX_HOST = 254;
const GONE_POLL_MS = 500;
const GONE_POLL_COUNT = 40;
const STATIC_DESTINATION = '10.50.0.0/16';

const prefix = `lc-vpc-smoke-tgw-${uniqueSuffix()}`;
const vpcRange = `10.${FIRST_SECOND_OCTET + Math.floor(Math.random() * OCTET_COUNT)}`;
const vpcCidr = `${vpcRange}.0.0/16`;
// EC2 answers the same settings with the existing gateway, so every run has its own address
const customerAddress = `203.0.113.${1 + Math.floor(Math.random() * MAX_HOST)}`;

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = {
  vpcId: null,
  prefixListId: null,
  transitGatewayId: null,
  attachmentId: null,
  routeTableId: null,
  vpnConnectionId: null,
  customerGatewayId: null,
};

function idFromUrl(page) {
  return new URL(page.url()).pathname.split('/').pop();
}

async function chooseAction({ page }, action, menu = 'Actions') {
  await page.getByRole('button', { name: menu, exact: true }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

/** A deleted attachment stays listed; the gateway cannot be deleted before it is gone. */
async function waitForDeletedAttachment() {
  for (let attempt = 0; attempt < GONE_POLL_COUNT; attempt += 1) {
    const response = await api('GET', `/vpc/transit-gateway-attachments/${created.attachmentId}`);
    if (response.status === 404) return;
    if ((await response.json()).transitGatewayAttachment.state === 'deleted') return;
    await new Promise((resolve) => setTimeout(resolve, GONE_POLL_MS));
  }
}

async function prepareNetwork() {
  await api('POST', '/s3/buckets', { name: prefix });
  const vpc = await api('POST', '/vpc/vpcs', { name: prefix, cidrBlock: vpcCidr });
  created.vpcId = (await vpc.json()).vpc.vpcId;
  await api('POST', '/vpc/subnets', {
    vpcId: created.vpcId,
    subnets: [
      { name: prefix, cidrBlock: `${vpcRange}.1.0/24`, availabilityZone: 'us-east-1a', tags: [] },
    ],
  });
  const prefixList = await api('POST', '/vpc/managed-prefix-lists', {
    name: prefix,
    addressFamily: 'IPv4',
    maxEntries: 1,
    entries: [{ cidr: '172.20.0.0/16', description: null }],
    tags: [],
  });
  created.prefixListId = (await prefixList.json()).prefixList.prefixListId;
}

async function createTransitGateway(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage('/vpc/transit-gateways/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-gateway`);
  await page.getByRole('textbox', { name: /^Description/ }).fill('Smoke test hub');
  await page.getByRole('checkbox', { name: /^Default route table association/ }).uncheck();
  await page.getByRole('button', { name: 'Add CIDR' }).click();
  await page.getByRole('textbox', { name: /CIDR 1/ }).fill('10.99.0.0/24');
  await screenshot('create-transit-gateway');
  await page.getByRole('button', { name: 'Create transit gateway', exact: true }).click();
  await expectText(/Transit gateway tgw-\w+ was created\./);
  created.transitGatewayId = idFromUrl(page);
  await page.getByText('Available', { exact: true }).first().waitFor();
  await screenshot('transit-gateway-details');
  log(`Created ${created.transitGatewayId}`);
}

async function logTraffic(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  await openPage(`/vpc/transit-gateways/${created.transitGatewayId}`);
  await chooseAction(tools, 'Create flow log');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(`${prefix}-flow-log`);
  await page.getByRole('radio', { name: 'Send to an Amazon S3 bucket' }).check();
  await page.getByRole('combobox', { name: /^S3 bucket ARN/ }).fill(`arn:aws:s3:::${prefix}`);
  await page.getByText('${tgw-id}').first().waitFor();
  await screenshot('create-transit-gateway-flow-log');
  await page.getByRole('button', { name: 'Create flow log', exact: true }).click();
  await expectText(/Flow log fl-\w+ was created\./);
  await page.getByRole('link', { name: `arn:aws:s3:::${prefix}` }).waitFor();
  await screenshot('transit-gateway-flow-logs');
  await page.getByRole('radio', { name: /^Select fl-/ }).check();
  await chooseAction(tools, 'Delete flow log', 'Flow log actions');
  await confirmDeletion();
  await expectText(/Flow log fl-\w+ was deleted\./);
  log('Created and deleted a flow log of the gateway');
}

async function attachVpc(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`/vpc/vpcs/${created.vpcId}`);
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Attach' }).click();
  await page.getByRole('menuitem', { name: 'Transit gateway' }).click();
  await chooseOption(/^Transit gateway ID/, new RegExp(created.transitGatewayId));
  await page.getByRole('checkbox', { name: 'Select us-east-1a' }).check();
  await screenshot('create-attachment');
  await page
    .getByRole('button', { name: 'Create transit gateway attachment', exact: true })
    .click();
  await expectText(/Transit gateway attachment tgw-attach-\w+ was created\./);
  created.attachmentId = idFromUrl(page);
  await page.getByText('Available', { exact: true }).first().waitFor();
  await screenshot('attachment-details');
  log(`Attached ${created.vpcId} with ${created.attachmentId}`);
}

async function createRouteTable(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage(
    `/vpc/transit-gateway-route-tables/create?transitGatewayId=${created.transitGatewayId}`,
  );
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-routes`);
  await screenshot('create-route-table');
  await page
    .getByRole('button', { name: 'Create transit gateway route table', exact: true })
    .click();
  await expectText(/Transit gateway route table tgw-rtb-\w+ was created\./);
  created.routeTableId = idFromUrl(page);
  await page.getByText('Available', { exact: true }).first().waitFor();
  log(`Created ${created.routeTableId}`);
}

/** The buttons of an empty table are there twice, and those of its dialog have the same name. */
async function createEntry({ page }, label, fillDialog) {
  await page.getByRole('button', { name: label }).first().click();
  const dialog = page.getByRole('dialog');
  await fillDialog(dialog);
  await dialog.getByRole('button', { name: label }).click();
}

async function chooseAttachment(dialog) {
  await dialog.getByRole('button', { name: /^Choose attachment/ }).click();
  await dialog.getByRole('option', { name: new RegExp(created.attachmentId) }).click();
}

async function fillRouteTable(tools) {
  const { page, log, screenshot, expectText } = tools;
  await createEntry(tools, 'Create association', async (dialog) => {
    await chooseAttachment(dialog);
    await screenshot('create-association');
  });
  await expectText(`The association of ${created.attachmentId} was created.`);
  await page.getByText('Associated', { exact: true }).waitFor();
  await screenshot('associations');

  await page.getByRole('tab', { name: 'Propagations' }).click();
  await createEntry(tools, 'Create propagation', chooseAttachment);
  await expectText(`The propagation of ${created.attachmentId} was created.`);
  await page.getByText('Enabled', { exact: true }).waitFor();

  await page.getByRole('tab', { name: 'Prefix list references' }).click();
  await createEntry(tools, 'Create prefix list reference', async (dialog) => {
    await dialog.getByRole('button', { name: /^Prefix list ID/ }).click();
    await dialog.getByRole('option', { name: new RegExp(created.prefixListId) }).click();
    await chooseAttachment(dialog);
    await screenshot('create-prefix-list-reference');
  });
  await expectText(`The reference to ${created.prefixListId} was created.`);
  await page.getByRole('link', { name: created.prefixListId }).waitFor();
  await screenshot('prefix-list-references');

  await page.getByRole('tab', { name: 'Routes' }).click();
  await page.getByRole('rowheader', { name: vpcCidr }).waitFor();
  await createEntry(tools, 'Create static route', async (dialog) => {
    await dialog.getByRole('textbox', { name: 'CIDR' }).fill(STATIC_DESTINATION);
    await dialog.getByRole('radio', { name: /^Blackhole/ }).check();
    await screenshot('create-static-route');
  });
  await expectText(`The static route for ${STATIC_DESTINATION} was created.`);
  await page.getByRole('radio', { name: `Select ${STATIC_DESTINATION}` }).check();
  await screenshot('routes');
  await chooseAction(tools, 'Replace static route', 'Actions for routes');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^Active/ }).check();
  await chooseAttachment(dialog);
  await dialog.getByRole('button', { name: 'Replace static route' }).click();
  await expectText(`The static route for ${STATIC_DESTINATION} was replaced.`);
  await page.getByText('Blackhole', { exact: true }).waitFor({ state: 'detached' });
  log(`Filled ${created.routeTableId}`);
}

async function connectVpn(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage('/vpc/vpn-connections/create');
  await page.getByRole('radio', { name: 'Transit gateway' }).check();
  await chooseOption(/^Transit gateway/, new RegExp(created.transitGatewayId));
  await page.getByRole('radio', { name: 'New' }).check();
  await page.getByRole('textbox', { name: 'IP address' }).fill(customerAddress);
  await screenshot('create-vpn-connection');
  await page.getByRole('button', { name: 'Create VPN connection', exact: true }).click();
  await expectText(/VPN connection vpn-\w+ was created\./);
  created.vpnConnectionId = idFromUrl(page);
  const response = await api('GET', `/vpc/vpn-connections/${created.vpnConnectionId}`);
  created.customerGatewayId = (await response.json()).vpnConnection.customerGatewayId;
  await page.getByRole('link', { name: created.transitGatewayId }).click();
  await page.getByRole('heading', { level: 1, name: created.transitGatewayId }).waitFor();
  await page.getByRole('tab', { name: 'Site-to-Site VPN connections' }).click();
  await page.getByRole('link', { name: created.vpnConnectionId }).waitFor();
  await screenshot('transit-gateway-vpn-connections');
  await api('DELETE', `/vpc/vpn-connections/${created.vpnConnectionId}`);
  log(`Connected and deleted ${created.vpnConnectionId}`);
}

async function changeGatewayAndAttachment(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(`/vpc/transit-gateways/${created.transitGatewayId}`);
  await chooseAction(tools, 'Modify transit gateway');
  await page.getByRole('checkbox', { name: /^Default route table association/ }).check();
  await chooseOption(/^Default association route table/, new RegExp(created.routeTableId));
  await page.getByRole('checkbox', { name: /^VPN ECMP support/ }).uncheck();
  await screenshot('modify-transit-gateway');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Transit gateway ${created.transitGatewayId} was modified.`);
  await page.getByRole('link', { name: created.routeTableId }).first().waitFor();

  await openPage(`/vpc/transit-gateway-attachments/${created.attachmentId}`);
  await chooseAction(tools, 'Modify transit gateway attachment');
  await page.getByRole('checkbox', { name: /^Appliance Mode support/ }).check();
  await page.getByRole('checkbox', { name: 'Select us-east-1a' }).waitFor();
  await screenshot('modify-attachment');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Transit gateway attachment ${created.attachmentId} was modified.`);
  await page.getByText('Available', { exact: true }).first().waitFor();

  // A default route table cannot be deleted
  await openPage(`/vpc/transit-gateways/${created.transitGatewayId}/modify`);
  await page.getByRole('checkbox', { name: /^Default route table association/ }).uncheck();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Transit gateway ${created.transitGatewayId} was modified.`);
  await page.getByText('Available', { exact: true }).first().waitFor();
  log('Changed the gateway and the attachment');
}

async function removeEverything(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  await openPage(`/vpc/transit-gateway-route-tables/${created.routeTableId}`);
  await page.getByRole('radio', { name: `Select ${created.attachmentId}` }).check();
  await chooseAction(tools, 'Delete association', 'Actions for associations');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete association' }).click();
  await expectText(`The association of ${created.attachmentId} was deleted.`);
  await page.getByText('No associations').waitFor();
  await openPage('/vpc/transit-gateway-route-tables');
  await page.getByRole('searchbox').fill(created.routeTableId);
  await page.getByRole('radio', { name: `Select ${created.routeTableId}` }).check();
  await screenshot('route-tables');
  await chooseAction(tools, 'Delete transit gateway route table');
  await confirmDeletion();
  await expectText(`Transit gateway route table ${created.routeTableId} was deleted.`);

  await openPage('/vpc/transit-gateway-attachments');
  await page.getByRole('searchbox').fill(created.attachmentId);
  await page.getByRole('radio', { name: `Select ${created.attachmentId}` }).check();
  await screenshot('attachments');
  await chooseAction(tools, 'Delete transit gateway attachment');
  await confirmDeletion();
  await expectText(`Transit gateway attachment ${created.attachmentId} was deleted.`);
  await waitForDeletedAttachment();

  await openPage('/vpc/transit-gateways');
  await page.getByRole('searchbox').fill(created.transitGatewayId);
  await page.getByRole('radio', { name: `Select ${created.transitGatewayId}` }).check();
  await screenshot('transit-gateways');
  await chooseAction(tools, 'Delete transit gateway');
  await screenshot('delete-transit-gateway');
  await confirmDeletion();
  await expectText(`Transit gateway ${created.transitGatewayId} was deleted.`);
  log('Deleted the route table, the attachment and the gateway');
}

/** Clean-up goes on when a step fails, because the walk may have deleted the resource already. */
async function tryDelete(apiPath) {
  await api('DELETE', apiPath).catch(() => {});
}

async function cleanUp() {
  if (created.vpnConnectionId) await tryDelete(`/vpc/vpn-connections/${created.vpnConnectionId}`);
  if (created.customerGatewayId) {
    await tryDelete(`/vpc/customer-gateways/${created.customerGatewayId}`);
  }
  if (created.attachmentId) {
    await tryDelete(`/vpc/transit-gateway-attachments/${created.attachmentId}`);
    await waitForDeletedAttachment();
  }
  // The gateway takes its route tables along, which hold the prefix list
  if (created.transitGatewayId) {
    await tryDelete(`/vpc/transit-gateways/${created.transitGatewayId}`);
  }
  await api('POST', `/s3/buckets/${prefix}/empty`).catch(() => {});
  await tryDelete(`/s3/buckets/${prefix}`);
  if (created.prefixListId) await tryDelete(`/vpc/managed-prefix-lists/${created.prefixListId}`);
  if (created.vpcId) await tryDelete(`/vpc/vpcs/${created.vpcId}`);
}

await runSmoke({
  name: 'vpc-transit-gateways',
  warmUpPaths: [
    '/vpc/transit-gateways/create',
    '/vpc/transit-gateway-attachments/create',
    '/vpc/transit-gateway-route-tables/create',
    '/vpc/vpn-connections/create',
  ],
  async walk(tools) {
    await prepareNetwork();
    await createTransitGateway(tools);
    await logTraffic(tools);
    await attachVpc(tools);
    await createRouteTable(tools);
    await fillRouteTable(tools);
    await connectVpn(tools);
    await changeGatewayAndAttachment(tools);
    await removeEverything(tools);
  },
  cleanUp,
});
