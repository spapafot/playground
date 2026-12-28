// Browser smoke test for the evaluators and evaluation configurations of Bedrock AgentCore. It
// creates an evaluator that uses a model, changes it, and uses it in an evaluation configuration
// that it changes, disables and deletes. Needs the emulator, the API and the web server.
// Usage: node scripts/smoke/agentcore-evaluations.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix().replace('-', '_');
const evaluatorName = `lc_ac_judge_${suffix}`;
const configurationName = `lc_ac_live_${suffix}`;
const roleName = `lc-ac-evaluation-${suffix}`;
// The service refuses the name of a log group that does not exist
const logGroupName = `/aws/lc-ac-agent-${suffix}`;
const API_PATH = '/bedrock-agentcore';
const LOG_GROUPS_PATH = '/cloudwatch/log-groups';
const PAGE_PATH = '/bedrock-agentcore/evaluations';
const EVALUATORS_PATH = `${PAGE_PATH}?tab=evaluators`;
const CONFIGURATIONS_PATH = `${PAGE_PATH}?tab=evaluation-configurations`;
const MODEL_ID = 'amazon.nova-micro-v1:0';

async function evaluator({ page, log, openPage, screenshot, expectText }) {
  log('Create an evaluator');
  await openPage(EVALUATORS_PATH);
  await page.getByRole('row', { name: /Builtin\.Correctness/ }).waitFor();
  await screenshot('evaluators');
  await page.getByRole('button', { name: 'Create custom evaluator' }).click();
  await page.getByRole('textbox', { name: 'Evaluator name' }).fill(evaluatorName);
  await page.getByRole('textbox', { name: 'Instruction' }).fill('Judge {assistant_turn}');
  await page.getByPlaceholder('Select model').fill(MODEL_ID);
  await page.keyboard.press('Escape');
  for (const [index, [value, label]] of [
    ['0', 'Bad'],
    ['1', 'Good'],
  ].entries()) {
    await page
      .getByRole('textbox', { name: /^Scale definitions.* Value/ })
      .nth(index)
      .fill(value);
    await page
      .getByRole('textbox', { name: /^Scale definitions.* Label/ })
      .nth(index)
      .fill(label);
  }
  await screenshot('evaluator-create');
  await page.getByRole('button', { name: 'Create custom evaluator' }).click();
  await expectText(`Evaluator ${evaluatorName} created.`);
  await page.getByRole('row', { name: /1 Good/ }).waitFor();
  await screenshot('evaluator-details');

  log('Change it');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // The visible part of a toggle is not its input
  await page.getByText('Set max. output tokens', { exact: true }).click();
  await page.getByRole('textbox', { name: /^Max\. output tokens/ }).fill('200');
  await screenshot('evaluator-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Evaluator ${evaluatorName} updated.`);
  await page.getByText('200', { exact: true }).waitFor();
}

async function configuration({ page, log, openPage, screenshot, expectText }) {
  await api('POST', LOG_GROUPS_PATH, { name: logGroupName });
  log('Create an evaluation configuration with the evaluator');
  await openPage(CONFIGURATIONS_PATH);
  await page.getByRole('button', { name: 'Create evaluation configuration' }).last().click();
  await page.getByRole('textbox', { name: 'Evaluation name' }).fill(configurationName);
  await page.getByRole('checkbox', { name: 'Correctness' }).check();
  await page.getByRole('searchbox', { name: 'Find evaluators' }).fill(evaluatorName);
  await page.getByRole('checkbox', { name: `Select ${evaluatorName}` }).check();
  await expectText('Select evaluators (2 selected)');
  await page.getByRole('textbox', { name: 'Cloudwatch log group' }).fill(logGroupName);
  await page.getByPlaceholder('Enter service name').fill('lc_agent.DEFAULT');
  await page.getByRole('button', { name: 'Add filter' }).click();
  await page.getByPlaceholder('Enter key').fill('tier');
  await page.getByPlaceholder('Enter value').fill('gold');
  await page.getByRole('textbox', { name: 'Role name' }).fill(roleName);
  await screenshot('configuration-create');
  await page.getByRole('button', { name: 'Create evaluation configuration' }).click();
  await expectText(/^Evaluation .+ created successfully$/);
  // The page refreshes itself until the service is ready
  await page.getByText('Enabled', { exact: true }).waitFor();
  await page.getByRole('row', { name: /^Correctness .*Builtin$/ }).waitFor();
  await screenshot('configuration-details');

  log('Change it');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('textbox', { name: 'Sampling rate', exact: true }).fill('25');
  await screenshot('configuration-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Evaluation configuration ${configurationName} updated.`);
  await page.getByText('25%', { exact: true }).waitFor();

  log('Its evaluator cannot be edited until the configuration is disabled');
  await openPage(EVALUATORS_PATH);
  await page.getByRole('radio', { name: `Select ${evaluatorName}` }).check();
  await page.getByRole('button', { name: /^Edit/, disabled: true }).waitFor();
  await openPage(CONFIGURATIONS_PATH);
  await page.getByRole('radio', { name: `Select ${configurationName}` }).check();
  await screenshot('configurations');
  await page.getByRole('button', { name: 'Disable', exact: true }).click();
  await expectText(`Evaluation configuration ${configurationName} disabled.`);

  log('Delete it');
  await page.getByRole('button', { name: 'Enable', exact: true, disabled: false }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete evaluation configuration' });
  await dialog.getByRole('textbox').fill('confirm');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText(`Evaluation configuration ${configurationName} was deleted.`);
}

async function deletion({ page, log, openPage, expectText, confirmDeletion }) {
  log('Delete the evaluator');
  await openPage(EVALUATORS_PATH);
  await page.getByRole('radio', { name: `Select ${evaluatorName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText(`Evaluator ${evaluatorName} was deleted.`);
}

async function walk(helpers) {
  await evaluator(helpers);
  await configuration(helpers);
  await deletion(helpers);
}

async function cleanUp() {
  const { evaluationConfigurations } = await (
    await api('GET', `${API_PATH}/evaluation-configurations`)
  ).json();
  const left = evaluationConfigurations.filter(({ name }) => name === configurationName);
  for (const { id } of left.filter(({ status }) => status !== 'DELETING')) {
    await api('DELETE', `${API_PATH}/evaluation-configurations/${id}`);
  }
  const { evaluators } = await (await api('GET', `${API_PATH}/evaluators`)).json();
  for (const { id } of evaluators.filter(({ name }) => name === evaluatorName)) {
    await api('DELETE', `${API_PATH}/evaluators/${id}`);
  }
  await api('DELETE', `/iam/roles/${roleName}`);
  // Its own log group and the one that the service made for the results
  const { logGroups } = await (await api('GET', LOG_GROUPS_PATH)).json();
  for (const { name } of logGroups.filter((group) => group.name.includes(suffix))) {
    await api('DELETE', `${LOG_GROUPS_PATH}/${encodeURIComponent(name)}`);
  }
}

await runSmoke({
  name: 'agentcore-evaluations',
  warmUpPaths: [
    EVALUATORS_PATH,
    `${PAGE_PATH}/evaluators/create`,
    `${PAGE_PATH}/evaluation-configurations/create`,
  ],
  walk,
  cleanUp,
});
