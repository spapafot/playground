// Browser smoke test for the A/B tests of Bedrock AgentCore. It creates an A/B test between two
// targets of a gateway and one between two configuration bundles, changes, starts, pauses, stops and
// deletes the first one. Needs the emulator, the API and the web server.
// Usage: node scripts/smoke/agentcore-optimizations.mjs [screenshot directory]
import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const nameSuffix = suffix.replace('-', '_');
const abTestName = `lc_ac_ab_${nameSuffix}`;
const bundleTestName = `lc_ac_abb_${nameSuffix}`;
const bundleName = `lc_ac_ab_bundle_${nameSuffix}`;
const evaluationName = `lc_ac_ab_eval_${nameSuffix}`;
const gatewayName = `lc-ac-ab-${suffix}`;
const gatewayRoleName = `lc-ac-ab-gw-${suffix}`;
const roleName = `lc-ac-ab-${suffix}`;
const bundleRoleName = `lc-ac-abb-${suffix}`;
// The service refuses the name of a log group that does not exist
const logGroupName = `/aws/lc-ac-ab-${nameSuffix}`;
const LOG_GROUPS_PATH = '/cloudwatch/log-groups';
const TARGET_NAMES = ['stable', 'next'];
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
  for (const name of TARGET_NAMES) {
    await create(`/gateways/${gateway.id}/targets`, {
      name,
      // Nothing calls the target, so its endpoint does not have to answer
      configuration: { type: 'MCP_SERVER', endpoint: 'https://example.com/mcp' },
      outboundAuth: { type: 'NONE' },
    });
  }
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
    // The wizard offers only enabled ones
    isEnabled: true,
  });
}

async function openVariants({ page, openPage, screenshot }, name, newRoleName) {
  await openPage(PAGE_PATH);
  await page.getByText(/splits no traffic/).waitFor();
  await page.getByRole('button', { name: 'Create A/B test' }).click();
  await page.getByRole('textbox', { name: 'A/B test name' }).fill(name);
  await page.getByRole('checkbox', { name: /^Enable this A\/B test/ }).uncheck();
  await page.getByRole('textbox', { name: 'Service role name' }).fill(newRoleName);
  await screenshot('ab-test-create-details');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
}

async function reviewAndCreate({ page, screenshot, expectText }, name, trafficWeight) {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('Step 2: Define control and variant').waitFor();
  await page.getByText(trafficWeight).waitFor();
  await page.getByRole('link', { name: gatewayName }).waitFor();
  await page.getByRole('link', { name: evaluationName }).first().waitFor();
  await screenshot('ab-test-create-review');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText(`A/B test ${name} created.`);
  await expectTitle(page, name);
  await page.getByText('Not started', { exact: true }).waitFor();
}

async function bundleCreation(helpers) {
  const { page, log, screenshot, chooseOption } = helpers;
  log('Create an A/B test between two configuration bundles');
  await openVariants(helpers, bundleTestName, bundleRoleName);
  await chooseOption(/^Gateway/, gatewayName);
  for (const row of ['Control', 'Variant'].map((name) => `${name} configuration bundle`)) {
    await chooseOption(new RegExp(`^${row} Configuration bundle`), bundleName);
    await page.getByRole('button', { name: new RegExp(`^${row} Branch`) }).click();
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: new RegExp(`^${row} Version`) }).click();
    await page.getByRole('option', { name: /\(latest\)/ }).click();
  }
  await chooseOption(/^Evaluation configuration/, evaluationName);
  await page.getByText('Correctness', { exact: true }).waitFor();
  await screenshot('ab-test-create-bundles');
  await reviewAndCreate(helpers, bundleTestName, '80% control, 20% variant');
}

async function creation(helpers) {
  const { page, log, screenshot, chooseOption } = helpers;
  log('Create an A/B test between two targets');
  await openVariants(helpers, abTestName, roleName);
  await page.getByRole('radio', { name: /^Select from gateway targets/ }).check();
  await chooseOption(/^Gateway/, gatewayName);
  await chooseOption(/^Control target Target/, TARGET_NAMES[0]);
  await chooseOption(/^Variant target Target/, TARGET_NAMES[1]);
  await page.getByRole('textbox', { name: 'Control target Traffic weight (%)' }).fill('70');
  await chooseOption(/^Control evaluation configuration/, evaluationName);
  await chooseOption(/^Variant evaluation configuration/, evaluationName);
  await screenshot('ab-test-create-targets');
  await reviewAndCreate(helpers, abTestName, '70% control, 30% variant');
  await page.getByRole('row', { name: /^Variant Gateway target next 30%/ }).waitFor();
}

async function change({ page, log, screenshot, expectText }) {
  log('Give the variant half of the traffic, on one path');
  // The page refreshes itself until the service is ready
  await page.getByRole('button', { name: 'Edit', exact: true, disabled: false }).click();
  await page.getByRole('textbox', { name: 'Traffic for the variant (%)' }).fill('50');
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
  await bundleCreation(helpers);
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
  for (const name of [abTestName, bundleTestName]) {
    await removeByName('/ab-tests', 'abTests', name);
  }
  await removeByName('/configuration-bundles', 'configurationBundles', bundleName);
  await removeByName('/evaluation-configurations', 'evaluationConfigurations', evaluationName);
  await removeGateway();
  for (const name of [roleName, bundleRoleName, gatewayRoleName])
    await api('DELETE', `/iam/roles/${name}`);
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
