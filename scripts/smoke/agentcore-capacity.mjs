// Browser smoke test for the capacity providers of Bedrock AgentCore. It creates one, changes and
// duplicates it, deploys an agent on it, and deletes everything. Needs the emulator, the API and
// the web server.
// Usage: node scripts/smoke/agentcore-capacity.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix().replace('-', '_');
const providerName = `lc_ac_capacity_${suffix}`;
const copyName = `${providerName}_copy`;
const agentName = `lc_ac_on_ec2_${suffix}`;
const roleName = `lc-ac-capacity-${suffix}`;
const API_PATH = '/bedrock-agentcore';
const PAGE_PATH = '/bedrock-agentcore/capacity-providers';
const DEPLOY_PATH = '/bedrock-agentcore/agents/create';
const IMAGE = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-capacity:v1';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;

async function waitUntilGone(path) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if ((await api('GET', path)).status === 404) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function choose(page, label, option) {
  await page.getByRole('button', { name: label }).click();
  await page.getByRole('option', { name: option }).first().click();
  await page.keyboard.press('Escape');
}

async function creation({ page, log, openPage, screenshot, expectText }) {
  log('Create a capacity provider');
  await openPage(PAGE_PATH);
  await page.getByText(/starts no EC2 instances/).waitFor();
  await screenshot('capacity-providers');
  await page.getByRole('button', { name: 'Create capacity provider' }).click();
  await page.getByPlaceholder('Enter a name').fill(providerName);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await page.getByRole('radio', { name: 'Linux (x86_64)' }).check();
  await page.getByRole('button', { name: /^Allowed instance types/ }).click();
  // The open list has its filter focused
  await page.keyboard.type('m5.large');
  await page.getByRole('option', { name: /^m5\.large/ }).click();
  await page.keyboard.press('Escape');
  await choose(page, /^VPC/, /vpc-/);
  await choose(page, /^Subnets/, /subnet-/);
  await choose(page, /^Security groups/, /sg-/);
  await page.getByRole('button', { name: 'Add volume' }).click();
  await page.getByPlaceholder('data', { exact: true }).fill('data');
  await page.getByPlaceholder('20', { exact: true }).fill('20');
  await page.getByRole('button', { name: /^Additional settings/ }).click();
  await choose(page, /^Monitoring/, 'Detailed');
  const volume = page.getByRole('group', { name: 'Volume data' });
  await volume.getByRole('textbox', { name: /^IOPS/ }).fill('4000');
  await volume.getByRole('textbox', { name: /^Throughput/ }).fill('300');
  await screenshot('capacity-provider-create');
  await page.getByRole('button', { name: 'Create capacity provider' }).click();
  await expectText(`Capacity provider ${providerName} is being created.`);

  log('Change its description');
  // The page refreshes itself until the service is ready
  await page.getByRole('button', { name: 'Edit', exact: true, disabled: false }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('For the shop');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Capacity provider ${providerName} updated.`);
  await screenshot('capacity-provider-details');

  log('Duplicate it');
  await page.getByRole('row', { name: /^data 20 GiB gp3 4,000 300 MiB\/s/ }).waitFor();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await page.getByText('m5.large').waitFor();
  await page.getByPlaceholder('data', { exact: true }).fill('data2');
  await screenshot('capacity-provider-duplicate');
  await page.getByRole('button', { name: 'Create capacity provider' }).click();
  await expectText(`Capacity provider ${copyName} is being created.`);
  // The renamed volume keeps its performance
  await page.getByRole('row', { name: /^data2 20 GiB gp3 4,000 300 MiB\/s/ }).waitFor();
}

async function agent({ page, log, openPage, screenshot, expectText }) {
  log('Deploy an agent on it');
  await openPage(DEPLOY_PATH);
  await page.getByPlaceholder('Enter agent name').fill(agentName);
  await page.getByRole('radio', { name: 'ECR Container' }).check();
  await page.getByPlaceholder('Enter or choose an image URI').fill(IMAGE);
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: 'Use another role' }).check();
  await page
    .getByRole('button', { name: /Choose a service role|Service role/ })
    .last()
    .click();
  await page.getByRole('option', { name: roleName }).click();
  await page.getByRole('radio', { name: /^Instances/ }).check();
  await page.getByRole('button', { name: /^Capacity provider/ }).click();
  await page.getByRole('option', { name: new RegExp(`^${providerName} `) }).click();
  await screenshot('agent-with-capacity-provider');
  await page.getByRole('button', { name: 'Create runtime', exact: true }).click();
  await expectText(`Agent ${agentName} created.`);
  await page.getByRole('link', { name: new RegExp(`^${providerName}-`) }).click();
  await page.getByRole('link', { name: new RegExp(`^${agentName}-`) }).waitFor();
  await screenshot('capacity-provider-with-agent');

  log('It cannot be deleted while the agent uses it');
  await page.getByRole('button', { name: 'Delete', exact: true, disabled: false }).click();
  await page
    .getByRole('dialog')
    .getByText(/Delete the agents first/)
    .waitFor();
  await screenshot('capacity-provider-in-use');
  await page.keyboard.press('Escape');
}

async function deletion({ page, log, openPage, expectText, confirmDeletion }) {
  log('Delete the copy');
  await openPage(PAGE_PATH);
  await page.getByRole('radio', { name: `Select ${copyName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true, disabled: false }).click();
  await confirmDeletion();
  await expectText(`Capacity provider ${copyName} was deleted.`);
}

async function walk(helpers) {
  await creation(helpers);
  await agent(helpers);
  await deletion(helpers);
}

async function cleanUp() {
  const { agentRuntimes } = await (await api('GET', `${API_PATH}/agent-runtimes`)).json();
  for (const { id } of agentRuntimes.filter(({ name }) => name === agentName)) {
    await api('DELETE', `${API_PATH}/agent-runtimes/${id}`);
    await waitUntilGone(`${API_PATH}/agent-runtimes/${id}`);
  }
  const { capacityProviders } = await (await api('GET', `${API_PATH}/capacity-providers`)).json();
  const left = capacityProviders.filter(
    ({ name, status }) => [providerName, copyName].includes(name) && status !== 'DELETING',
  );
  for (const { id } of left) await api('DELETE', `${API_PATH}/capacity-providers/${id}`);
  await api('DELETE', `/iam/roles/${roleName}`);
}

await runSmoke({
  name: 'agentcore-capacity',
  warmUpPaths: [PAGE_PATH, `${PAGE_PATH}/create`, DEPLOY_PATH],
  walk,
  cleanUp,
});
