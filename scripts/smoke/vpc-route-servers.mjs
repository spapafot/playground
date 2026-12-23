// Browser smoke test for VPC route servers. Needs the API, the web dev server and the emulator
// running. Usage: node scripts/smoke/vpc-route-servers.mjs [screenshot directory]
//
// It creates its own VPC and subnet in 10.225.0.0/16-10.239.0.0/16 through the API. From the
// pages it creates a route server, associates it, adds an endpoint, a peer and a propagation,
// and removes all of them again. Clean-up deletes what is left.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 225;
const SECOND_OCTET_COUNT = 15;

const prefix = `lc-vpc-smoke-rs-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, subnetId: null, routeServerId: null };

const serverPath = (part = '') => `/vpc/route-servers/${created.routeServerId}${part}`;

async function createNetwork() {
  const vpcResponse = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-vpc`,
    cidrBlock: `10.${secondOctet}.0.0/16`,
  });
  created.vpcId = (await vpcResponse.json()).vpc.vpcId;
  const subnetResponse = await api('POST', '/vpc/subnets', {
    vpcId: created.vpcId,
    subnets: [
      {
        name: `${prefix}-a`,
        cidrBlock: `10.${secondOctet}.1.0/24`,
        availabilityZone: 'us-east-1a',
      },
    ],
  });
  created.subnetId = (await subnetResponse.json()).subnets[0].subnetId;
}

async function openEntryAction({ page }, rowName, menu, action) {
  await page.getByRole('radio', { name: rowName }).check();
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name: action }).click();
  await page.getByRole('dialog').waitFor();
}

async function walkCreate(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage('/vpc/route-servers/create');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-server`);
  await page.getByRole('button', { name: 'Create route server', exact: true }).click();
  await expectText('Enter a whole number from 1 to 4294967295.');
  await page.getByRole('textbox', { name: 'Amazon side ASN' }).fill('65001');
  await page.getByRole('radio', { name: 'Enable' }).check();
  await screenshot('create-route-server');
  await page.getByRole('button', { name: 'Create route server', exact: true }).click();
  await expectText(/Route server rs-\w+ was created\./);
  created.routeServerId = new URL(page.url()).pathname.split('/').pop();
  await page.getByRole('heading', { level: 1, name: created.routeServerId }).waitFor();
  await page.getByText('No association').waitFor();
  await screenshot('route-server');
  log(`Created route server ${created.routeServerId}`);
}

async function walkAssociation(tools) {
  const { page, log, screenshot, expectText, chooseOption } = tools;
  const label = 'Associate route server';
  await page.getByRole('button', { name: label }).click();
  await chooseOption(/^VPC ID/, new RegExp(created.vpcId));
  await screenshot('associate');
  await page.getByRole('dialog').getByRole('button', { name: label }).click();
  await expectText(`Route server ${created.routeServerId} was associated with ${created.vpcId}.`);
  await page.getByRole('button', { name: 'Disassociate route server' }).waitFor();
  await screenshot('associated');
  log('Associated the route server with the VPC');
}

async function walkEndpoint(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(serverPath('?tab=route-server-endpoints'));
  await page.getByRole('button', { name: 'Create route server endpoint' }).first().click();
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-endpoint`);
  await chooseOption(/^Subnet/, new RegExp(created.subnetId));
  await screenshot('create-endpoint');
  await page.getByRole('button', { name: 'Create route server endpoint', exact: true }).click();
  await expectText('The route server endpoint was created.');
  await page.getByRole('row', { name: /rse-\w+.*Available/ }).waitFor();
  await screenshot('endpoints');

  const refusal = await fetchStatus('DELETE', `/vpc/subnets/${created.subnetId}`);
  if (refusal !== 409) throw new Error(`Delete subnet answered ${refusal} instead of 409.`);
  log('Created an endpoint, which keeps its subnet from being deleted');
}

/** The status of a request that is expected to fail, which api() would turn into an error. */
async function fetchStatus(method, path) {
  const baseUrl = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
  return (await fetch(`${baseUrl}${path}`, { method })).status;
}

async function walkPeer(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(serverPath('?tab=route-server-peers'));
  await page.getByRole('button', { name: 'Create route server peer' }).first().click();
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-peer`);
  await chooseOption(/^Route server endpoint ID/, /rse-/);
  await page.getByRole('textbox', { name: 'Peer address' }).fill(`10.${secondOctet}.1.50`);
  await page.getByRole('textbox', { name: 'Peer ASN' }).fill('65002');
  await page.getByRole('radio', { name: /^BFD/ }).check();
  await screenshot('create-peer');
  await page.getByRole('button', { name: 'Create route server peer', exact: true }).click();
  await expectText('The route server peer was created.');
  await page.getByRole('row', { name: /rsp-\w+.*Available/ }).waitFor();
  await screenshot('peers');
  log('Created a peer');
}

async function walkPropagation(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  await openPage(serverPath('?tab=propagations'));
  await page.getByRole('button', { name: 'Enable propagation' }).first().click();
  await chooseOption(/^Route table Select/, /rtb-/);
  await screenshot('enable-propagation');
  await page.getByRole('dialog').getByRole('button', { name: 'Enable propagation' }).click();
  await expectText(/The propagation to rtb-\w+ was enabled\./);
  await page.getByRole('row', { name: /rtb-\w+.*Available/ }).waitFor();
  await screenshot('propagations');

  await openEntryAction(tools, /Select rtb-/, 'Actions for propagations', 'Disable propagation');
  await screenshot('disable-propagation');
  await page.getByRole('dialog').getByRole('button', { name: 'Disable propagation' }).click();
  await expectText(/The propagation to rtb-\w+ was disabled\./);
  log('Enabled and disabled a propagation');
}

async function walkRemoval(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  await openPage(serverPath('?tab=route-server-peers'));
  await openEntryAction(
    tools,
    /Select rsp-/,
    'Actions for route server peers',
    'Delete route server peer',
  );
  await confirmDeletion();
  await expectText(/Route server peer rsp-\w+ was deleted\./);

  await openPage(serverPath('?tab=route-server-endpoints'));
  await openEntryAction(
    tools,
    /Select rse-/,
    'Actions for route server endpoints',
    'Delete route server endpoint',
  );
  await screenshot('delete-endpoint');
  await confirmDeletion();
  await expectText(/Route server endpoint rse-\w+ was deleted\./);

  await openPage(serverPath());
  await page.getByRole('button', { name: 'Disassociate route server' }).click();
  await screenshot('disassociate');
  await page.getByRole('dialog').getByRole('button', { name: 'Disassociate route server' }).click();
  await expectText(
    `Route server ${created.routeServerId} was disassociated from ${created.vpcId}.`,
  );
  await page.getByText('No association').waitFor();
  log('Deleted the peer and the endpoint, and disassociated the VPC');
}

async function walkList(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  const { routeServerId } = created;
  await openPage('/vpc/route-servers');
  await page.getByRole('searchbox').fill(routeServerId);
  await openEntryAction(tools, `Select ${routeServerId}`, /^Actions$/, 'Modify route server');
  await page.getByRole('dialog').getByRole('radio', { name: 'Disable' }).check();
  await screenshot('modify-route-server');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Route server ${routeServerId} was modified.`);
  await page.getByRole('row', { name: new RegExp(`${routeServerId}.*Disabled`) }).waitFor();
  await screenshot('route-servers');

  await openEntryAction(tools, `Select ${routeServerId}`, /^Actions$/, 'Delete route server');
  await confirmDeletion();
  await expectText(`Route server ${routeServerId} was deleted.`);
  log('Changed the persist setting from the list and deleted the route server');
}

async function removeParts(part, key, idKey) {
  const response = await api('GET', serverPath(`/${part}`));
  if (!response.ok) return;
  for (const entry of (await response.json())[key]) {
    if (!entry.state?.startsWith('delet')) {
      await api('DELETE', serverPath(`/${part}/${entry[idKey]}`));
    }
  }
}

async function cleanUp() {
  if (created.routeServerId) {
    await removeParts('peers', 'peers', 'peerId');
    await removeParts('endpoints', 'endpoints', 'endpointId');
    const response = await api('GET', serverPath());
    const routeServer = response.ok ? (await response.json()).routeServer : null;
    if (routeServer?.vpcId) await api('DELETE', serverPath('/association'));
    if (routeServer && !routeServer.state?.startsWith('delet')) await api('DELETE', serverPath());
  }
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
}

await runSmoke({
  name: 'vpc-route-servers',
  warmUpPaths: ['/vpc/route-servers', '/vpc/route-servers/create'],
  walk: async (tools) => {
    await createNetwork();
    await walkCreate(tools);
    await walkAssociation(tools);
    await walkEndpoint(tools);
    await walkPeer(tools);
    await walkPropagation(tools);
    await walkRemoval(tools);
    await walkList(tools);
  },
  cleanUp,
});
