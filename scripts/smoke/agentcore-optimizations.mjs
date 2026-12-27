// Browser smoke test for the A/B tests of Bedrock AgentCore. It creates an A/B test between a target
// of a gateway and a configuration bundle, changes, starts, pauses, stops and deletes it. Needs the
// emulator, the API and the web server.
// Usage: node scripts/smoke/agentcore-optimizations.mjs [screenshot directory]
import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const nameSuffix = suffix.replace('-', '_');
const abTestName = `lc_ac_ab_${nameSuffix}`;
const bundleName = `lc_ac_ab_bundle_${nameSuffix}`;
const evaluationName = `lc_ac_ab_eval_${nameSuffix}`;
const gatewayName = `lc-ac-ab-${suffix}`;
const gatewayRoleName = `lc-ac-ab-gw-${suffix}`;
const roleName = `lc-ac-ab-${suffix}`;
// The service refuses the name of a log group that does not exist
const logGroupName = `/aws/lc-ac-ab-${nameSuffix}`;
const LOG_GROUPS_PATH = '/cloudwatch/log-groups';
const TARGET_NAME = 'stable';
const API_PATH = '/bedrock-agentcore';
const PAGE_PATH = '/bedrock-agentcore/optimizations';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;

async function read(path) {
  return (await api('GET', `${API_PATH}${path}`)).json();
}

async function create(path, body) {
  const response = await api('POST', `${API_PATH}${path}`, body);
  if (response.status !== 201) throw new Error(`POST ${path}: ${await response.text()}`);
  return response.json();
}

async function waitUntil(isDone) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (await isDone()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createCandidates() {
  const { role } = await create('/service-roles', { roleName: gatewayRoleName });
  const { gateway } = await create('/gateways', {
    name: gatewayName,
    roleArn: role.arn,
    authorizer: { type: 'AWS_IAM' },
  });
  await waitUntil(async () => (await read(`/gateways/${gateway.id}`)).gateway.status === 'READY');
  await create(`/gateways/${gateway.id}/targets`, {
    name: TARGET_NAME,
    // Nothing calls the target, so its endpoint does not have to answer
    configuration: { type: 'MCP_SERVER', endpoint: 'https://example.com/mcp' },
    outboundAuth: { type: 'NONE' },
  });
  await create('/configuration-bundles', {
    name: bundleName,
    components: [{ id: gateway.arn, configuration: '{"systemPrompt":"Be brief."}' }],
  });
  await api('POST', LOG_GROUPS_PATH, { name: logGroupName });
  await create('/evaluation-configurations', {
    name: evaluationName,
    serviceNames: ['lc_agent.DEFAULT'],
    logGroupNames: [logGroupName],
    evaluatorIds: ['Builtin.Correctness'],
    samplingPercentage: 10,
    roleArn: role.arn,
    isEnabled: false,
  });
}

async function creation(helpers) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = helpers;
  log('Create an A/B test between a target and a configuration bundle');
  await openPage(PAGE_PATH);
  await page.getByText(/splits no traffic/).waitFor();
  await screenshot('optimizations');
  await page.getByRole('button', { name: 'Create A/B test' }).click();
  await page.getByPlaceholder('Enter a name').fill(abTestName);
  await chooseOption(/^Gateway/, gatewayName);
  await page.getByRole('textbox', { name: 'Traffic for the treatment (%)' }).fill('20');
  await page.getByText(/The control gets the other 80%/).waitFor();
  await chooseOption(/^Control target/, TARGET_NAME);
  await page
    .getByRole('radiogroup', { name: 'Treatment type' })
    .getByRole('radio', { name: 'Configuration bundle' })
    .check();
  await chooseOption(/^Treatment configuration bundle/, bundleName);
  await page.getByRole('button', { name: /^Treatment bundle version/ }).click();
  await page.getByRole('option').first().click();
  await chooseOption(/^Evaluation configuration/, evaluationName);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot('ab-test-create');
  await page.getByRole('button', { name: 'Create A/B test' }).click();
  await expectText(`A/B test ${abTestName} created.`);
  await expectTitle(page, abTestName);
  await page.getByText('Not started', { exact: true }).waitFor();
}

async function change({ page, log, screenshot, expectText }) {
  log('Give the treatment half of the traffic, on one path');
  // The page refreshes itself until the service is ready
  await page.getByRole('button', { name: 'Edit', exact: true, disabled: false }).click();
  await page.getByRole('textbox', { name: 'Traffic for the treatment (%)' }).fill('50');
  await page.getByRole('textbox', { name: /^Target path/ }).fill('/shop');
  await screenshot('ab-test-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`A/B test ${abTestName} updated.`);
  await page.getByRole('row', { name: /^Control Gateway target stable 50%/ }).waitFor();
  await page.getByText('/shop', { exact: true }).waitFor();
}

async function execution({ page, log, screenshot, expectText }) {
  const run = async (label, result, status) => {
    log(`${label} the A/B test`);
    await page.getByRole('button', { name: label, exact: true, disabled: false }).click();
    await expectText(`A/B test ${abTestName} ${result}.`);
    await page.getByText(status, { exact: true }).waitFor();
  };
  await run('Start', 'started', 'Running');
  await run('Pause', 'paused', 'Paused');
  await run('Stop', 'stopped', 'Stopped');
  await screenshot('ab-test-details');
}

async function deletion({ page, log, openPage, screenshot, expectText, confirmDeletion }) {
  log('Delete the A/B test on the list');
  await openPage(PAGE_PATH);
  await page.getByRole('radio', { name: `Select ${abTestName}` }).check();
  await screenshot('ab-tests');
  await page.getByRole('button', { name: 'Delete', exact: true, disabled: false }).click();
  await confirmDeletion();
  await expectText(`A/B test ${abTestName} was deleted.`);
}

async function walk(helpers) {
  await createCandidates();
  await creation(helpers);
  await change(helpers);
  await execution(helpers);
  await deletion(helpers);
}

async function removeByName(listPath, key, name) {
  const resources = (await read(listPath))[key].filter((resource) => resource.name === name);
  for (const { id } of resources) await api('DELETE', `${API_PATH}${listPath}/${id}`);
}

async function removeGateway() {
  const { gateways } = await read('/gateways');
  for (const { id } of gateways.filter(({ name }) => name === gatewayName)) {
    const targetsPath = `/gateways/${id}/targets`;
    for (const target of (await read(targetsPath)).targets) {
      await api('DELETE', `${API_PATH}${targetsPath}/${target.id}`);
    }
    await waitUntil(async () => (await read(targetsPath)).targets.length === 0);
    await api('DELETE', `${API_PATH}/gateways/${id}`);
  }
}

async function cleanUp() {
  await removeByName('/ab-tests', 'abTests', abTestName);
  await removeByName('/configuration-bundles', 'configurationBundles', bundleName);
  await removeByName('/evaluation-configurations', 'evaluationConfigurations', evaluationName);
  await removeGateway();
  for (const name of [roleName, gatewayRoleName]) await api('DELETE', `/iam/roles/${name}`);
  // Its own log group and the one that the service made for the results
  const { logGroups } = await (await api('GET', LOG_GROUPS_PATH)).json();
  for (const { name } of logGroups.filter((group) => group.name.includes(nameSuffix))) {
    await api('DELETE', `${LOG_GROUPS_PATH}/${encodeURIComponent(name)}`);
  }
}

await runSmoke({
  name: 'agentcore-optimizations',
  warmUpPaths: [PAGE_PATH, `${PAGE_PATH}/ab-tests/create`],
  walk,
  cleanUp,
});
