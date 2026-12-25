// Browser smoke test for the evaluators of Bedrock AgentCore. It creates an evaluator that uses a
// model, changes it, and deletes it. Needs the emulator, the API and the web server.
// Usage: node scripts/smoke/agentcore-evaluations.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix().replace('-', '_');
const evaluatorName = `lc_ac_judge_${suffix}`;
const API_PATH = '/bedrock-agentcore';
const PAGE_PATH = '/bedrock-agentcore/evaluations';
const EVALUATORS_PATH = `${PAGE_PATH}?tab=evaluators`;
const MODEL_ID = 'amazon.nova-micro-v1:0';

async function walk({ page, log, openPage, screenshot, expectText, confirmDeletion }) {
  log('Create an evaluator');
  await openPage(EVALUATORS_PATH);
  await page.getByRole('row', { name: /Builtin\.Correctness/ }).waitFor();
  await screenshot('evaluators');
  await page.getByRole('button', { name: 'Create custom evaluator' }).click();
  await page.getByPlaceholder('Enter a name').fill(evaluatorName);
  await page.getByRole('textbox', { name: 'Instructions' }).fill('Judge {assistant_turn}');
  await page.getByPlaceholder('Choose or enter a model ID').fill(MODEL_ID);
  await page.keyboard.press('Escape');
  for (const [index, [value, label]] of [
    ['0', 'Bad'],
    ['1', 'Good'],
  ].entries()) {
    await page.getByPlaceholder('0', { exact: true }).nth(index).fill(value);
    await page.getByPlaceholder('Good', { exact: true }).nth(index).fill(label);
  }
  await screenshot('evaluator-create');
  await page.getByRole('button', { name: 'Create custom evaluator' }).click();
  await expectText(`Evaluator ${evaluatorName} created.`);
  await page.getByRole('row', { name: /1 Good/ }).waitFor();
  await screenshot('evaluator-details');

  log('Change it');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('textbox', { name: /^Maximum tokens/ }).fill('200');
  await screenshot('evaluator-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(`Evaluator ${evaluatorName} updated.`);
  await page.getByText('200', { exact: true }).waitFor();

  log('Delete it');
  await openPage(EVALUATORS_PATH);
  await page.getByRole('radio', { name: `Select ${evaluatorName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText(`Evaluator ${evaluatorName} was deleted.`);
}

async function cleanUp() {
  const { evaluators } = await (await api('GET', `${API_PATH}/evaluators`)).json();
  for (const { id } of evaluators.filter(({ name }) => name === evaluatorName)) {
    await api('DELETE', `${API_PATH}/evaluators/${id}`);
  }
}

await runSmoke({
  name: 'agentcore-evaluations',
  warmUpPaths: [EVALUATORS_PATH, `${PAGE_PATH}/evaluators/create`],
  walk,
  cleanUp,
});
