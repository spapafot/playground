// Browser smoke test for the policy engines of Bedrock AgentCore. It creates a policy engine with a
// policy, changes both, gives the policy engine to a gateway and takes it away again. Needs the
// emulator, the API and the web server.
// Usage: node scripts/smoke/agentcore-policy.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const engineName = `lc_ac_engine_${suffix.replace('-', '_')}`;
const policyName = `lc_ac_policy_${suffix.replace('-', '_')}`;
const gatewayName = `lc-ac-gw-${suffix}`;
const roleName = `lc-ac-policy-${suffix}`;
const API_PATH = '/bedrock-agentcore';
const PAGE_PATH = '/bedrock-agentcore/policy';
const STATEMENT = 'permit(principal, action, resource is AgentCore::Gateway);';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;

async function waitUntilGone(path) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if ((await api('GET', path)).status === 404) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createGateway() {
  const { role } = await (await api('POST', `${API_PATH}/service-roles`, { roleName })).json();
  await api('POST', `${API_PATH}/gateways`, {
    name: gatewayName,
    roleArn: role.arn,
    authorizer: { type: 'AWS_IAM' },
  });
}

async function engine({ page, log, openPage, screenshot, expectText }) {
  log('Create a policy engine');
  await openPage(PAGE_PATH);
  await page.getByText(/enforces none of them/).waitFor();
  await screenshot('policy');
  await page.getByRole('button', { name: 'Create policy engine' }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Create policy engine' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill(engineName);
  await dialog.getByRole('textbox', { name: /^Description/ }).fill('The shop');
  await screenshot('policy-engine-create');
  await dialog.getByRole('button', { name: 'Create policy engine' }).click();
  await expectText(`Policy engine ${engineName} is being created.`);

  log('Change its description');
  // The page refreshes itself until the service is ready
  const edit = page.getByRole('button', { name: 'Edit', exact: true, disabled: false }).first();
  await edit.click();
  await page.getByRole('dialog').getByRole('textbox').fill('The shop and its refunds');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Policy engine ${engineName} updated.`);
}

async function policy({ page, log, screenshot, expectText }) {
  log('Create a policy');
  await page.getByRole('button', { name: 'Create policy', exact: true, disabled: false }).click();
  await page.getByPlaceholder('Enter a name').fill(policyName);
  await page.getByRole('textbox', { name: 'Cedar statement' }).fill(STATEMENT);
  await screenshot('policy-create');
  await page.getByRole('button', { name: 'Create policy', exact: true }).click();
  await expectText(`Policy ${policyName} is being created.`);
  await page.getByText(STATEMENT, { exact: true }).waitFor();
  await screenshot('policy-details');

  log('Only log its decisions');
  await page.getByRole('button', { name: 'Edit', exact: true, disabled: false }).click();
  await page.getByRole('radio', { name: /Log only/ }).check();
  await screenshot('policy-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Policy ${policyName} updated.`);
  await page.getByText('Log only', { exact: true }).waitFor();
}

/** The service refuses a change of a gateway that it still updates. */
async function waitForGateway() {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const { gateways } = await (await api('GET', `${API_PATH}/gateways`)).json();
    if (gateways.find(({ name }) => name === gatewayName)?.status === 'READY') return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function openEngine({ page, openPage }) {
  await openPage(PAGE_PATH);
  await page.getByRole('link', { name: engineName }).click();
  await page.getByRole('heading', { name: 'Policy engine details' }).waitFor();
}

async function associate({ page, screenshot, expectText }) {
  await page.getByRole('button', { name: 'Associate Gateway' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Gateway/ }).click();
  await page.getByRole('option', { name: gatewayName }).click();
  await dialog.getByRole('radio', { name: /Enforce/ }).check();
  await screenshot('policy-associate');
  await dialog.getByRole('button', { name: 'Associate', exact: true }).click();
  await expectText(`Policy engine of gateway ${gatewayName} updated.`);
  await page.getByRole('link', { name: gatewayName }).waitFor();
}

async function disassociate({ page, expectText }) {
  await page.getByRole('button', { name: 'Disassociate', disabled: false }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disassociate' }).click();
  await expectText(`Gateway ${gatewayName} no longer uses policy engine ${engineName}.`);
}

async function association(helpers) {
  const { page, log, screenshot } = helpers;
  log('Give the policy engine to a gateway and take it away again');
  await openEngine(helpers);
  await associate(helpers);
  await screenshot('policy-engine-details');
  await page.getByRole('radio', { name: `Select ${gatewayName}` }).check();
  await disassociate(helpers);
  await page.getByText('No associated gateways').waitFor();

  log('The same on the page of the gateway, where the section goes with the policy engine');
  await waitForGateway();
  await openEngine(helpers);
  await associate(helpers);
  await page.getByRole('link', { name: gatewayName }).click();
  await disassociate(helpers);
  await openEngine(helpers);
}

async function deletion({ page, log, screenshot, expectText, confirmDeletion }) {
  log('Delete the policy, then the policy engine');
  await page.getByRole('radio', { name: `Select ${policyName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true, disabled: false }).last().click();
  await confirmDeletion();
  await expectText(`Policy ${policyName} was deleted.`);
  await page.getByText('No policies').waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: `Delete policy engine ${engineName}` });
  await dialog.getByRole('textbox').fill('delete');
  await screenshot('policy-engine-delete');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expectText(`Policy engine ${engineName} was deleted.`);
}

async function walk(helpers) {
  await createGateway();
  await engine(helpers);
  await policy(helpers);
  await association(helpers);
  await deletion(helpers);
}

async function cleanUp() {
  const { gateways } = await (await api('GET', `${API_PATH}/gateways`)).json();
  for (const { id } of gateways.filter(({ name }) => name === gatewayName)) {
    await api('DELETE', `${API_PATH}/gateways/${id}`);
  }
  const { policyEngines } = await (await api('GET', `${API_PATH}/policy-engines`)).json();
  const left = policyEngines.filter(
    ({ name, status }) => name === engineName && status !== 'DELETING',
  );
  for (const { id } of left) {
    const policiesPath = `${API_PATH}/policy-engines/${id}/policies`;
    const { policies } = await (await api('GET', policiesPath)).json();
    for (const { id: policyId } of policies) {
      await api('DELETE', `${policiesPath}/${policyId}`);
      await waitUntilGone(`${policiesPath}/${policyId}`);
    }
    await api('DELETE', `${API_PATH}/policy-engines/${id}`);
  }
  await api('DELETE', `/iam/roles/${roleName}`);
}

await runSmoke({
  name: 'agentcore-policy',
  warmUpPaths: [PAGE_PATH],
  walk,
  cleanUp,
});
