// Browser smoke test for EC2 Spot Requests: a Spot Fleet from parameters set by hand (create,
// scale down and up, history, cancel), a second one from a launch template, the pricing history
// and the placement score. Needs the API, the web dev server and the emulator running, and
// removes everything it made; cancelled requests stay listed, as they do on AWS.
// Usage: node scripts/smoke/ec2-spot.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const SPOT_PATH = '/ec2/spot-requests';
const DEFAULT_ROLE_NAME = 'aws-ec2-spot-fleet-tagging-role';
const suffix = uniqueSuffix();
const names = {
  fleet: `lc-ec2-spot-${suffix}`,
  templateFleet: `lc-ec2-spot-template-fleet-${suffix}`,
  template: `lc-ec2-spot-template-${suffix}`,
};
let hadDefaultRole = true;

async function getJson(path) {
  return (await api('GET', path)).json();
}

async function findFleets() {
  const { spotRequests } = await getJson(SPOT_PATH);
  return spotRequests.filter((request) =>
    [names.fleet, names.templateFleet].includes(request.name),
  );
}

async function hasDefaultRole() {
  const { roles } = await getJson(`${SPOT_PATH}/fleet-roles`);
  return roles.some((role) => role.name === DEFAULT_ROLE_NAME);
}

/** The list of instance types is virtual, so an option exists only after a search. */
async function chooseInstanceTypes(page, instanceTypes) {
  await page.getByRole('button', { name: /^Instance types/ }).click();
  const filter = page.getByRole('combobox').last();
  for (const instanceType of instanceTypes) {
    await filter.fill(instanceType);
    await page.getByRole('option').filter({ hasText: instanceType }).first().click();
  }
  await page.keyboard.press('Escape');
}

async function addNameTag(page, name) {
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByRole('textbox', { name: 'Key' }).fill('Name');
  await page.getByRole('textbox', { name: 'Value' }).fill(name);
}

async function openAction(page, action) {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: action }).click();
  return page.getByRole('dialog');
}

async function setCapacity(page, expectText, capacity) {
  const dialog = await openAction(page, 'Modify target capacity');
  await dialog.getByLabel('New target capacity').fill(String(capacity));
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expectText(/Successfully modified the target capacity/);
}

/** The Instances tab follows the fleet, so its counter ends at the number of instances. */
async function expectInstanceCount(page, count) {
  await page.getByRole('heading', { name: `Instances (${count})` }).waitFor();
}

async function walkFleet({ page, log, openPage, screenshot, expectText }) {
  log('Create a Spot Fleet request from parameters set by hand');
  await openPage(`${SPOT_PATH}/create-fleet`);
  await expectText(/al2023-ami-/);
  await page
    .getByRole('button', { name: /^Security groups/ })
    .last()
    .click();
  await page.getByRole('option', { name: /^default/ }).click();
  await page.keyboard.press('Escape');
  await chooseInstanceTypes(page, ['t3.micro', 'm5.large']);
  await page.getByRole('spinbutton', { name: 'Total target capacity' }).fill('2');
  await page.getByRole('checkbox', { name: 'Maintain target capacity' }).check();
  await addNameTag(page, names.fleet);
  await screenshot('create-fleet');
  await page.getByRole('button', { name: 'Launch', exact: true }).click();
  await expectText(/Successfully created the Spot Fleet request sfr-/);
  await screenshot('fleet-detail');

  log('Scale the fleet down and up');
  await page.getByRole('tab', { name: 'Instances' }).click();
  await expectInstanceCount(page, 2);
  await screenshot('fleet-instances');
  await setCapacity(page, expectText, 1);
  await expectInstanceCount(page, 1);
  await setCapacity(page, expectText, 3);
  await expectInstanceCount(page, 3);
  await page.getByRole('tab', { name: 'History' }).click();
  await expectText('launched');
  await screenshot('fleet-history');

  log('Cancel the fleet from the list');
  const [{ requestId }] = await findFleets();
  await openPage(SPOT_PATH);
  await page.getByRole('searchbox').fill(names.fleet);
  await page.getByRole('radio', { name: `Select ${requestId}` }).check();
  await screenshot('spot-requests');
  const dialog = await openAction(page, 'Cancel request');
  await screenshot('cancel-request');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expectText(`Successfully cancelled the Spot request ${requestId}`);
}

async function walkTemplateFleet({ page, log, openPage, screenshot, expectText }) {
  log('Create a Spot Fleet request from a launch template');
  const { images } = await getJson('/ec2/images?scope=public');
  const image = images.find((item) => /^al2023-ami-2023.*-x86_64$/.test(item.name));
  const created = await api('POST', '/ec2/launch-templates', {
    launchTemplateName: names.template,
    data: { imageId: image.imageId, instanceType: 't3.micro' },
    tags: [],
  });
  const { launchTemplate } = await created.json();
  await openPage(`/ec2/launch-templates/${launchTemplate.launchTemplateId}`);
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Create Spot Fleet' }).click();
  await expectText('t3.micro');
  await addNameTag(page, names.templateFleet);
  await screenshot('create-fleet-from-template');
  await page.getByRole('button', { name: 'Launch', exact: true }).click();
  await expectText(/Successfully created the Spot Fleet request sfr-/);
  await page.getByRole('tab', { name: 'Instances' }).click();
  await expectInstanceCount(page, 1);
}

async function walkTools({ page, log, openPage, screenshot, expectText }) {
  log('Look at the prices and score a request');
  await openPage(`${SPOT_PATH}/pricing-history`);
  await expectText('us-east-1a');
  await screenshot('pricing-history');
  await openPage(`${SPOT_PATH}/placement-score`);
  await chooseInstanceTypes(page, ['t3.micro', 'm5.large', 'm5.xlarge']);
  await page.getByRole('checkbox', { name: /per Availability Zone/ }).check();
  await page.getByRole('button', { name: 'Calculate placement scores' }).click();
  await expectText(/^\d+\/10$/);
  await screenshot('placement-score');
}

async function cleanUp() {
  const fleets = await findFleets();
  const requestIds = fleets
    .filter((fleet) => ['active', 'submitted', 'cancelled_running'].includes(fleet.state))
    .map((fleet) => fleet.requestId);
  if (requestIds.length > 0) {
    await api('POST', `${SPOT_PATH}/cancel`, { requestIds, terminateInstances: true });
  }
  const { launchTemplates } = await getJson('/ec2/launch-templates');
  for (const template of launchTemplates) {
    if (template.launchTemplateName === names.template) {
      await api('DELETE', `/ec2/launch-templates/${template.launchTemplateId}`);
    }
  }
  if (!hadDefaultRole && (await hasDefaultRole())) {
    await api('DELETE', `/iam/roles/${DEFAULT_ROLE_NAME}`);
  }
}

await runSmoke({
  name: 'ec2-spot',
  warmUpPaths: [SPOT_PATH],
  walk: async (tools) => {
    hadDefaultRole = await hasDefaultRole();
    await walkFleet(tools);
    await walkTemplateFleet(tools);
    await walkTools(tools);
  },
  cleanUp,
});
