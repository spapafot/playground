// Browser smoke test for the harness pages and the Playground of Bedrock AgentCore. It creates a
// harness with a tool, reads its details, changes it, talks to it in the Playground, answers its
// tool request, and deletes it with its memory. Needs the emulator, the API and the web server.
// Usage: node scripts/smoke/agentcore-harness.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const harnessName = `lc_ac_smoke_${suffix.replace('-', '_')}`;
const roleName = `lc-ac-smoke-${suffix}`;
const MODEL_ID = 'amazon.nova-micro-v1:0';
const MODEL_NAME = 'Nova Micro';
const MISSING_FUNCTION_ARN = `arn:aws:lambda:us-east-1:000000000000:function:lc-ac-smoke-${suffix}`;
const bucketName = `lc-ac-smoke-${suffix}`;
const SKILL_URI = `s3://${bucketName}/sum/`;
const AGENTS_PATH = '/bedrock-agentcore/agents';

/** A skill that the harness can only read with the permission of its new role. */
async function createSkill() {
  await api('POST', '/s3/buckets', { name: bucketName });
  await api('PUT', `/s3/buckets/${bucketName}/object?key=sum%2FSKILL.md`);
}

/** Opens sections of the page. The side menu has items with the same names. */
async function openSections(page, names) {
  for (const name of names) {
    await page.getByRole('main').getByRole('button', { name }).first().click();
  }
}

async function chooseModel(page) {
  await page.getByRole('button', { name: 'Change model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select model' });
  await dialog.getByRole('option', { name: 'Amazon', exact: true }).click();
  await dialog.getByRole('option', { name: MODEL_NAME, exact: true }).click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
}

async function walk({ page, log, openPage, screenshot, expectText, confirmDeletion }) {
  await createSkill();
  log('Create a harness');
  await openPage('/bedrock-agentcore/harnesses/create');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(harnessName);
  await chooseModel(page);
  await page.getByRole('textbox', { name: /^System prompt/ }).fill('You help.');
  await openSections(page, [/^Tools - optional/, /^Skills - optional/, /^Lifecycle hooks/]);
  await page.getByText('Code interpreter tool', { exact: true }).click();
  await page.getByRole('button', { name: /^Code interpreter tool/ }).click();
  await page.getByRole('option', { name: /AWS built-in/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add skill' }).click();
  await page.getByRole('button', { name: 'Add S3 URL' }).click();
  await page.getByRole('searchbox', { name: 'S3 URI of skill 1' }).fill(SKILL_URI);
  await screenshot('add-skill');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(/^The new service role gets permission to read it/);
  await page.getByRole('button', { name: 'Add lifecycle hook' }).click();
  await page.getByRole('button', { name: 'Add Lambda hook' }).click();
  await page.getByRole('textbox', { name: 'Hook name' }).fill('guard');
  // The function is missing, so what the hook does without a decision counts
  await page.getByRole('combobox', { name: 'Lambda function' }).fill(MISSING_FUNCTION_ARN);
  await page.getByRole('button', { name: /^Failure mode decision/ }).click();
  await page.getByRole('option', { name: 'Allow the step' }).click();
  await screenshot('add-hook');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(/^guard: Before an invocation, Lambda /);
  await openSections(page, [/^Permissions/]);
  await page.getByRole('textbox', { name: 'Role name' }).fill(roleName);
  await screenshot('create');
  await page.getByRole('button', { name: 'Create Harness' }).click();
  await expectText(`${harnessName}, Version 1 was successfully created.`);
  await page.getByRole('heading', { level: 1, name: harnessName }).waitFor();
  await expectText(MODEL_ID);
  await page.getByRole('row', { name: /code_interpreter/ }).waitFor();
  await page.getByRole('row', { name: `${SKILL_URI} S3` }).waitFor();
  await page.getByRole('row', { name: /^Before an invocation Lambda guard/ }).waitFor();
  await screenshot('details');

  log('Change its limits and move it into a VPC');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await openSections(page, [/^Skills - optional/, /^Advanced configurations/]);
  await expectText(
    /^The service role needs s3:GetObject on arn:aws:s3:::.* and s3:ListBucket on arn/,
  );
  await page.getByRole('radio', { name: /^VPC/ }).check();
  await page.getByRole('button', { name: /^VPC/ }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: /^Subnets/ }).click();
  await page.getByRole('option').first().click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Security groups/ }).click();
  await page.getByRole('option').first().click();
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Max Iterations' }).fill('5');
  await screenshot('edit');
  await page.getByRole('button', { name: 'Update Harness' }).click();
  await expectText(`Harness ${harnessName} updated.`);
  await expectText(/^subnet-/);

  log('Test it in the Playground');
  await openPage('/bedrock-agentcore/harnesses/playground');
  await expectText('Welcome to Playground');
  await screenshot('playground-welcome');
  await page.getByRole('button', { name: /Select a Harness/ }).click();
  await page.getByRole('option', { name: harnessName }).click();
  await page.getByRole('button', { name: 'Test Harness' }).click();
  const prompt = page.getByRole('textbox', { name: 'Write a prompt' });
  await prompt.waitFor();
  await screenshot('playground-first-view');
  for (const section of ['Tools', 'Skills', 'Parameters', 'Invocation limits']) {
    // The side menu has a section "Tools" too
    await page.getByRole('main').getByRole('button', { name: section, exact: true }).click();
  }
  await screenshot('playground-configs');
  await page.getByRole('textbox', { name: 'Timeout duration' }).fill('600');
  await screenshot('playground-configs-limits');
  await prompt.fill('What is the weather?');
  await page.getByRole('button', { name: 'Send prompt' }).click();
  await expectText(/^Hook guard \(Before an invocation\): allowed/);
  await page.getByRole('textbox', { name: /^Result of code_interpreter/ }).fill('Sunny');
  await screenshot('playground-tool');
  await page.getByRole('button', { name: 'Send result' }).click();
  await expectText(/No language model runs in this emulator.*Sunny/);
  await screenshot('playground-answer');

  log('Cut the answer in this chat only, then stop the session');
  await page.getByRole('button', { name: 'Remove Code interpreter' }).click();
  await page.getByRole('textbox', { name: 'Max tokens' }).fill('5');
  await prompt.fill('And tomorrow?');
  await prompt.press('Enter');
  await expectText('No language model runs in');
  await page.getByRole('button', { name: 'New session' }).click();
  await page.getByRole('menuitem', { name: /^Stop current session/ }).waitFor();
  await screenshot('playground-new-session');
  await page.getByRole('menuitem', { name: /^Stop current session/ }).click();
  await expectText(/^Session .* stopped\.$/);

  log('Delete it with its memory');
  await openPage(AGENTS_PATH);
  await page.getByRole('radio', { name: `Select ${harnessName}` }).check();
  await screenshot('agents');
  await page.getByRole('button', { name: 'Delete harness' }).click();
  await page.getByRole('checkbox', { name: /Also delete the managed memory/ }).check();
  await confirmDeletion();
  await expectText(`Harness ${harnessName} deleted.`);
}

async function cleanUp() {
  const { harnesses } = await (await api('GET', '/bedrock-agentcore/harnesses')).json();
  const left = harnesses.filter(({ name }) => name === harnessName);
  for (const { id } of left) {
    await api('DELETE', `/bedrock-agentcore/harnesses/${id}?withManagedMemory=true`);
  }
  // The emulator keeps the workload identity of the runtime behind a deleted harness
  const response = await api('GET', '/bedrock-agentcore/workload-identities');
  const { workloadIdentities } = await response.json();
  for (const { name } of workloadIdentities) {
    if (name.startsWith(`harness_${harnessName}-`)) {
      await api('DELETE', `/bedrock-agentcore/workload-identities/${name}`);
    }
  }
  await api('DELETE', `/iam/roles/${roleName}`);
  await api('POST', `/s3/buckets/${bucketName}/empty`);
  await api('DELETE', `/s3/buckets/${bucketName}`);
}

await runSmoke({
  name: 'agentcore-harness',
  warmUpPaths: [
    AGENTS_PATH,
    '/bedrock-agentcore/harnesses/create',
    '/bedrock-agentcore/harnesses/playground',
  ],
  walk,
  cleanUp,
});
