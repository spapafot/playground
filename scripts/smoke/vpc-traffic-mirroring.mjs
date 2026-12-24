// Browser smoke test for VPC Traffic Mirroring. Needs the API, the web dev server and the
// emulator running. Usage: node scripts/smoke/vpc-traffic-mirroring.mjs [screenshot directory]
//
// It creates its own VPC in 10.240.0.0/16-10.249.0.0/16, a subnet and two network interfaces
// through the API. From the pages it creates a target, a filter and a session, changes the rules
// and the session, and deletes all of them again. Clean-up deletes what is left.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 240;
const SECOND_OCTET_COUNT = 10;

const prefix = `lc-vpc-smoke-tm-${uniqueSuffix()}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = {
  vpcId: null,
  interfaceIds: [],
  targetId: null,
  filterId: null,
  sessionId: null,
};

async function createInterface(subnetId, description) {
  const response = await api('POST', '/ec2/network-interfaces', { subnetId, description });
  const { networkInterfaceId } = (await response.json()).networkInterface;
  created.interfaceIds.push(networkInterfaceId);
}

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
  const { subnetId } = (await subnetResponse.json()).subnets[0];
  await createInterface(subnetId, 'source');
  await createInterface(subnetId, 'monitor');
}

/** Waits for the details page after a create and returns the ID in its address. */
async function readCreatedId({ page, expectText }, resourceType, idPrefix) {
  await expectText(new RegExp(`${resourceType} ${idPrefix}-\\w+ was created\\.`));
  const id = new URL(page.url()).pathname.split('/').pop();
  await page.getByRole('heading', { level: 1, name: id }).waitFor();
  return id;
}

async function openAction({ page }, rowName, menu, action) {
  await page.getByRole('radio', { name: rowName }).check();
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name: action }).click();
  await page.getByRole('dialog').waitFor();
}

async function walkTarget(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  const label = 'Create traffic mirror target';
  await openPage('/vpc/traffic-mirror-targets/create');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-monitor`);
  await page.getByRole('button', { name: label, exact: true }).click();
  await expectText('Select a target.');
  await screenshot('create-target-errors');
  await chooseOption(/^Target Select/, new RegExp(created.interfaceIds[1]));
  await screenshot('create-target');
  await page.getByRole('button', { name: label, exact: true }).click();
  created.targetId = await readCreatedId(tools, 'Traffic mirror target', 'tmt');
  await page.getByRole('link', { name: created.interfaceIds[1] }).waitFor();
  await screenshot('target');
  log(`Created target ${created.targetId}`);
}

async function walkFilter(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  const label = 'Create traffic mirror filter';
  await openPage('/vpc/traffic-mirror-filters/create');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-filter`);
  await page.getByRole('checkbox', { name: /^amazon-dns/ }).check();
  await page.getByRole('button', { name: 'Add inbound rule' }).click();
  const rule = page.getByRole('group', { name: 'Inbound rule 1' });
  await rule.getByRole('button', { name: /^Protocol/ }).click();
  await page.getByRole('option', { name: 'TCP (6)' }).click();
  await rule.getByRole('textbox', { name: /^Destination port range/ }).fill('90-80');
  await page.getByRole('button', { name: 'Add outbound rule' }).click();
  await page.getByRole('button', { name: label, exact: true }).click();
  await expectText('Enter a port from 0 to 65535 or a range such as 1024-65535.');
  await screenshot('create-filter-errors');
  await rule.getByRole('textbox', { name: /^Destination port range/ }).fill('443');
  await page.getByRole('button', { name: label, exact: true }).click();
  created.filterId = await readCreatedId(tools, 'Traffic mirror filter', 'tmf');
  await page.getByRole('row', { name: /TCP \(6\)/ }).waitFor();
  await screenshot('filter-inbound-rules');
  log(`Created filter ${created.filterId}`);
}

async function walkRules(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  const dialog = page.getByRole('dialog');
  await openAction(tools, 'Select rule 100', 'Actions for inbound rules', 'Modify rule');
  await screenshot('modify-rule');
  await dialog.getByRole('button', { name: /^Protocol/ }).click();
  await page.getByRole('option', { name: 'All protocols' }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectText('Rule 100 was modified.');
  await page.getByRole('row', { name: /All protocols/ }).waitFor();

  await openPage(`/vpc/traffic-mirror-filters/${created.filterId}?tab=outbound-rules`);
  await page.getByRole('button', { name: 'Add outbound rule' }).first().click();
  await dialog.getByRole('textbox', { name: 'Source CIDR block' }).fill('::/0');
  await dialog.getByRole('button', { name: 'Add outbound rule' }).click();
  await expectText('The source and the destination must both be IPv4 or both be IPv6.');
  await screenshot('add-rule-errors');
  await dialog.getByRole('textbox', { name: 'Destination CIDR block' }).fill('::/0');
  await dialog.getByRole('button', { name: 'Add outbound rule' }).click();
  await expectText('Rule 200 was added.');
  await page.getByRole('radio', { name: 'Select rule 200' }).waitFor();
  await screenshot('filter-outbound-rules');

  await openAction(tools, 'Select rule 200', 'Actions for outbound rules', 'Delete rule');
  await dialog.getByRole('button', { name: 'Delete rule' }).click();
  await expectText('Rule 200 was deleted.');
  log('Changed, added and deleted rules');
}

async function walkSession(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = tools;
  const label = 'Create traffic mirror session';
  const [sourceId, monitorId] = created.interfaceIds;
  await openPage('/vpc/traffic-mirror-sessions/create');
  await page.getByRole('textbox', { name: /^Name/ }).fill(`${prefix}-session`);
  await page.getByRole('button', { name: label, exact: true }).click();
  await expectText('Select a traffic mirror filter.');
  await screenshot('create-session-errors');
  await page.getByRole('button', { name: /^Mirror source/ }).click();
  const monitorOption = page.getByRole('option', { name: new RegExp(monitorId) });
  await monitorOption.waitFor();
  if ((await monitorOption.getAttribute('aria-disabled')) !== 'true') {
    throw new Error('The interface of the mirror target can be chosen as the source.');
  }
  await page.getByRole('option', { name: new RegExp(sourceId) }).click();
  await chooseOption(/^Mirror target/, new RegExp(created.targetId));
  await chooseOption(/^Filter Select/, new RegExp(created.filterId));
  await page.getByRole('textbox', { name: /^Packet length/ }).fill('100');
  await screenshot('create-session');
  await page.getByRole('button', { name: label, exact: true }).click();
  created.sessionId = await readCreatedId(tools, 'Traffic mirror session', 'tms');
  await screenshot('session');

  await openPage(`/vpc/traffic-mirror-sessions/${created.sessionId}/modify`);
  await page.getByRole('textbox', { name: /^Packet length/ }).fill('');
  await page.getByRole('textbox', { name: 'Session number' }).fill('5');
  await screenshot('modify-session');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Traffic mirror session ${created.sessionId} was modified.`);
  await expectText('Entire packet');
  log(`Created and modified session ${created.sessionId}`);
}

async function walkDeletion(tools) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = tools;
  for (const [segment, key] of [
    ['sessions', 'sessionId'],
    ['filters', 'filterId'],
    ['targets', 'targetId'],
  ]) {
    const id = created[key];
    const resourceType = `traffic mirror ${segment.slice(0, -1)}`;
    await openPage(`/vpc/traffic-mirror-${segment}`);
    await page.getByRole('searchbox').fill(id);
    await page.getByRole('radio', { name: `Select ${id}` }).waitFor();
    await screenshot(`${segment}-list`);
    await openAction(tools, `Select ${id}`, /^Actions$/, `Delete ${resourceType}`);
    await confirmDeletion();
    await expectText(new RegExp(`${id} was deleted`));
    created[key] = null;
  }
  log('Deleted the session, the filter and the target from their lists');
}

async function cleanUp() {
  const { vpcId, interfaceIds, sessionId, filterId, targetId } = created;
  if (sessionId) await api('DELETE', `/vpc/traffic-mirror-sessions/${sessionId}`);
  if (filterId) await api('DELETE', `/vpc/traffic-mirror-filters/${filterId}`);
  if (targetId) await api('DELETE', `/vpc/traffic-mirror-targets/${targetId}`);
  for (const id of interfaceIds) await api('DELETE', `/ec2/network-interfaces/${id}`);
  if (vpcId) await api('DELETE', `/vpc/vpcs/${vpcId}`);
}

await runSmoke({
  name: 'vpc-traffic-mirroring',
  warmUpPaths: [
    '/vpc/traffic-mirror-sessions',
    '/vpc/traffic-mirror-targets/create',
    '/vpc/traffic-mirror-filters/create',
  ],
  walk: async (tools) => {
    await createNetwork();
    await walkTarget(tools);
    await walkFilter(tools);
    await walkRules(tools);
    await walkSession(tools);
    await walkDeletion(tools);
  },
  cleanUp,
});
