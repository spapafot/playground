// Browser smoke test for the VPN pages of the VPC console. Needs the API, the web dev server and
// the emulator running.
// Usage: node scripts/smoke/vpc-vpn.mjs [screenshot directory]
//
// It creates a VPC in 10.190.0.0/16-10.199.0.0/16 through the API. From the pages it creates a
// customer gateway and a virtual private gateway, attaches the second one to the VPC and turns route
// propagation on. It then runs a VPN connection between them through its forms, with the activity
// log of one tunnel, and deletes all three.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 190;
const OCTET_COUNT = 10;
const MAX_HOST = 254;

const prefix = `lc-vpc-smoke-vpn-${uniqueSuffix()}`;
const vpcCidr = `10.${FIRST_SECOND_OCTET + Math.floor(Math.random() * OCTET_COUNT)}.0.0/16`;
// EC2 answers the same settings with the existing gateway, so every run has its own address
const customerAddress = `198.51.100.${1 + Math.floor(Math.random() * MAX_HOST)}`;

const logGroupName = `/${prefix}/tunnels`;

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = {
  vpcId: null,
  customerGatewayId: null,
  virtualPrivateGatewayId: null,
  vpnConnectionId: null,
  hasLogGroup: false,
};

function idFromUrl(page) {
  return new URL(page.url()).pathname.split('/').pop();
}

async function chooseAction({ page }, action) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

async function createCustomerGateway(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage('/vpc/customer-gateways/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-cgw`);
  await page.getByRole('textbox', { name: 'BGP ASN' }).fill('65010');
  await page.getByRole('textbox', { name: 'IP address' }).fill(customerAddress);
  await page.getByRole('textbox', { name: /^Device/ }).fill(`${prefix}-router`);
  await screenshot('create-customer-gateway');
  await page.getByRole('button', { name: 'Create customer gateway', exact: true }).click();
  await expectText(/Customer gateway cgw-\w+ was created\./);
  created.customerGatewayId = idFromUrl(page);
  await screenshot('customer-gateway-details');
  log(`Created ${created.customerGatewayId}`);
}

async function createVirtualPrivateGateway(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage('/vpc/virtual-private-gateways/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-vgw`);
  await page.getByRole('radio', { name: 'Custom ASN' }).check();
  await page.getByRole('textbox', { name: 'Enter custom ASN' }).fill('64555');
  await screenshot('create-virtual-private-gateway');
  await page.getByRole('button', { name: 'Create virtual private gateway', exact: true }).click();
  await expectText(/Virtual private gateway vgw-\w+ was created\./);
  created.virtualPrivateGatewayId = idFromUrl(page);

  await openPage(`/vpc/vpcs/${created.vpcId}`);
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Attach' }).click();
  await page.getByRole('menuitem', { name: 'Virtual private gateway' }).click();
  await chooseOption(/^Virtual private gateway/, new RegExp(created.virtualPrivateGatewayId));
  await screenshot('attach-virtual-private-gateway');
  await page.getByRole('button', { name: 'Attach virtual private gateway' }).click();
  await expectText(/Virtual private gateway vgw-\w+ was attached to vpc-\w+\./);
  await page.getByRole('link', { name: new RegExp(created.virtualPrivateGatewayId) }).waitFor();
  await screenshot('vpc-with-virtual-private-gateway');
  log(`Attached ${created.virtualPrivateGatewayId} to ${created.vpcId}`);
}

async function enablePropagation(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  const response = await api('GET', `/vpc/route-tables?vpcId=${created.vpcId}`);
  const [{ routeTableId }] = (await response.json()).routeTables;
  await openPage(`/vpc/route-tables/${routeTableId}?tab=route-propagation`);
  await page.getByRole('cell', { name: 'No', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Edit route propagation' }).click();
  await page.getByRole('checkbox', { name: /Enable/ }).check();
  await screenshot('edit-route-propagation');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`You have successfully updated route propagation for ${routeTableId}.`);
  await page.getByRole('cell', { name: 'Yes', exact: true }).waitFor();
  await screenshot('route-propagation');
  log(`Turned route propagation on in ${routeTableId}`);
}

async function createVpnConnection(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage('/vpc/vpn-connections/create');
  await page.getByRole('textbox', { name: 'Name' }).fill(`${prefix}-vpn`);
  await chooseOption(/^Virtual private gateway/, new RegExp(created.virtualPrivateGatewayId));
  await chooseOption(/^Customer gateway ID/, new RegExp(created.customerGatewayId));
  await page.getByRole('radio', { name: 'Static' }).check();
  await page.getByRole('button', { name: 'Add static route' }).click();
  await page.getByRole('textbox', { name: /Static IP prefix 1/ }).fill('192.168.10.0/24');
  await screenshot('create-vpn-connection');
  await page.getByRole('button', { name: /Tunnel 1 options/ }).click();
  await page.getByRole('textbox', { name: 'Pre-shared key for tunnel 1' }).fill('example_key_1');
  await screenshot('create-vpn-connection-tunnel');
  await page.getByRole('button', { name: 'Create VPN connection', exact: true }).click();
  await expectText(/VPN connection vpn-\w+ was created\./);
  created.vpnConnectionId = idFromUrl(page);
  await page.getByText('Available', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: /Tunnel 1 options/ }).click();
  await screenshot('vpn-connection-details');
  log(`Created ${created.vpnConnectionId}`);
}

async function changeVpnConnection(tools) {
  const { page, log, screenshot, expectText, chooseOption } = tools;
  await chooseAction(tools, 'Modify VPN tunnel options');
  await chooseOption(/^VPN tunnel outside IP address/, /tunnel 2/);
  await chooseOption(/^DPD timeout action/, /Restart/);
  await page.getByRole('checkbox', { name: /Tunnel activity log/ }).check();
  await chooseOption(/^Amazon CloudWatch log group/, new RegExp(logGroupName));
  await chooseOption(/^Output format/, /text/);
  await screenshot('modify-vpn-tunnel-options');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(/Tunnel [\d.]+ of VPN connection vpn-\w+ was updated\./);
  await page.getByRole('button', { name: /Tunnel 2 options/ }).click();
  await page.getByRole('link', { name: logGroupName }).waitFor();
  await screenshot('vpn-tunnel-activity-log');

  await chooseAction(tools, 'Modify VPN connection options');
  await page.getByRole('textbox', { name: /^Remote IPv4 network CIDR/ }).fill(vpcCidr);
  await screenshot('modify-vpn-connection-options');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(/The options of VPN connection vpn-\w+ were updated\./);
  await page.getByText(vpcCidr, { exact: true }).waitFor();

  await chooseAction(tools, 'Edit static routes');
  await page.getByRole('button', { name: 'Add static route' }).click();
  await page.getByRole('textbox', { name: /Static IP prefix 2/ }).fill('192.168.20.0/24');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(/The static routes of VPN connection vpn-\w+ were updated\./);
  await page.getByRole('rowheader', { name: '192.168.20.0/24' }).waitFor();
  await screenshot('vpn-static-routes');

  const download = page.waitForEvent('download');
  await chooseAction(tools, 'Download configuration');
  const fileName = (await download).suggestedFilename();
  if (fileName !== `${created.vpnConnectionId}.xml`) {
    throw new Error(`Unexpected configuration file ${fileName}`);
  }
  log(`Changed ${created.vpnConnectionId} and downloaded its configuration`);
}

async function deleteVpnConnection(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  await openPage(`/vpc/customer-gateways/${created.customerGatewayId}`);
  await page.getByRole('link', { name: created.vpnConnectionId }).click();
  await page.getByRole('heading', { level: 1, name: created.vpnConnectionId }).waitFor();
  await openPage('/vpc/vpn-connections');
  await page.getByRole('searchbox').fill(created.vpnConnectionId);
  await page.getByRole('radio', { name: `Select ${created.vpnConnectionId}` }).check();
  await screenshot('vpn-connections');
  await chooseAction(tools, 'Delete VPN connection');
  await confirmDeletion();
  await expectText(`VPN connection ${created.vpnConnectionId} was deleted.`);
  log(`Deleted ${created.vpnConnectionId}`);
}

async function removeGateways(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  await openPage('/vpc/virtual-private-gateways');
  await page.getByRole('searchbox').fill(created.virtualPrivateGatewayId);
  await page.getByRole('radio', { name: `Select ${created.virtualPrivateGatewayId}` }).check();
  await screenshot('virtual-private-gateways');
  await chooseAction(tools, 'Detach from VPC');
  await screenshot('detach-from-vpc');
  await page.getByRole('button', { name: 'Detach virtual private gateway' }).click();
  await expectText(/Virtual private gateway vgw-\w+ was detached from vpc-\w+\./);
  await page.getByText('Detached', { exact: true }).waitFor();
  await chooseAction(tools, 'Delete virtual private gateway');
  await confirmDeletion();
  await expectText(`Virtual private gateway ${created.virtualPrivateGatewayId} was deleted.`);

  await openPage('/vpc/customer-gateways');
  await page.getByRole('searchbox').fill(created.customerGatewayId);
  await page.getByRole('radio', { name: `Select ${created.customerGatewayId}` }).check();
  await screenshot('customer-gateways');
  await chooseAction(tools, 'Delete customer gateway');
  await confirmDeletion();
  await expectText(`Customer gateway ${created.customerGatewayId} was deleted.`);
  log('Deleted both gateways');
}

async function cleanUp() {
  // The connection holds both gateways, and Delete VPC detaches the virtual private one
  if (created.vpnConnectionId) {
    await api('DELETE', `/vpc/vpn-connections/${created.vpnConnectionId}`);
  }
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
  if (created.hasLogGroup) {
    await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
  }
  for (const [segment, id] of [
    ['virtual-private-gateways', created.virtualPrivateGatewayId],
    ['customer-gateways', created.customerGatewayId],
  ]) {
    if (id) await api('DELETE', `/vpc/${segment}/${id}`);
  }
}

await runSmoke({
  name: 'vpc-vpn',
  warmUpPaths: [
    '/vpc/customer-gateways/create',
    '/vpc/virtual-private-gateways/create',
    '/vpc/vpn-connections/create',
  ],
  async walk(tools) {
    const response = await api('POST', '/vpc/vpcs', { name: prefix, cidrBlock: vpcCidr });
    created.vpcId = (await response.json()).vpc.vpcId;
    await api('POST', '/cloudwatch/log-groups', { name: logGroupName });
    created.hasLogGroup = true;
    await createCustomerGateway(tools);
    await createVirtualPrivateGateway(tools);
    await enablePropagation(tools);
    await createVpnConnection(tools);
    await changeVpnConnection(tools);
    await deleteVpnConnection(tools);
    await removeGateways(tools);
  },
  cleanUp,
});
