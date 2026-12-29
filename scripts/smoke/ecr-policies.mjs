// Browser smoke test for the ECR pages around a repository's images: the lifecycle policy with
// its preview, and scanning. It creates a repository with a KMS key and scan on push, pushes two
// small images through the ECR API, so it needs no Docker, and deletes everything it makes.
// Usage: node scripts/smoke/ecr-policies.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_ENDPOINT and EMULATOR_DIR (default ~/.aws/emulator).
import { pushTestImage } from '../../apps/api/src/services/ecr/test-images.ts';
import { createEmulatorEcrClient } from './lib/emulator-clients.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const ecr = createEmulatorEcrClient();
const suffix = uniqueSuffix();
const repositoryName = `lc-ecr-policies-${suffix}`;
const repositoryApi = `/ecr/repositories/${repositoryName}`;
const repositoryPath = `/ecr/private-registry/repositories/${repositoryName}`;

const pushImage = (tag) => pushTestImage(ecr, { repositoryName, tag, content: tag });

async function walk(smoke) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = smoke;

  log('Create a repository with a KMS key and scan on push');
  await openPage('/ecr/private-registry/repositories/create');
  await page.getByRole('textbox', { name: 'Repository name' }).fill(repositoryName);
  await page.getByRole('radio', { name: /^AWS KMS/ }).click();
  await page.getByRole('combobox', { name: 'AWS KMS key' }).waitFor();
  await page.getByRole('checkbox', { name: /Scan on push$/ }).click();
  await screenshot('create-with-kms-and-scan');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectText(`Successfully created private repository, ${repositoryName}.`);
  await pushImage('v1');

  log('Scan on push, and a second scan refused for a day');
  await page.getByRole('button', { name: 'refresh images' }).click();
  await page.getByRole('link', { name: 'v1', exact: true }).click();
  // The image holds no operating system, which the scanner does not support
  await expectText(/UnsupportedImageError/);
  await screenshot('image-scan');
  await openPage(`${repositoryPath}/edit`);
  await page.getByRole('checkbox', { name: /Scan on push$/ }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Manual', { exact: true }).waitFor();
  await screenshot('summary');
  await pushImage('v2');
  await openPage(repositoryPath);
  await page.getByRole('checkbox', { name: 'Select v2' }).click();
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  await expectText(/^The scan of v2 was started/);

  log('Create, preview, edit and delete lifecycle rules');
  await openPage(`${repositoryPath}?tab=lifecycle`);
  await expectText('No lifecycle policy');
  await page.getByRole('button', { name: 'Create rule' }).first().click();
  const createDialog = page.getByRole('dialog', { name: 'Create lifecycle rule' });
  await createDialog.getByRole('textbox', { name: 'Rule description' }).fill('Keep one image');
  await createDialog.getByRole('button', { name: /^Image status/ }).click();
  await page.getByRole('option', { name: 'Any' }).click();
  await createDialog.getByRole('button', { name: /^Match criteria/ }).click();
  await page.getByRole('option', { name: 'Image count', exact: true }).click();
  await createDialog.getByRole('spinbutton', { name: 'Image count' }).fill('1');
  await createDialog.getByRole('button', { name: /^Rule action/ }).click();
  await page.getByRole('option', { name: 'Archive' }).click();
  await screenshot('create-lifecycle-rule');
  await createDialog.getByRole('button', { name: 'Create rule' }).click();
  await expectText('Lifecycle rule 1 was created.');

  await page.getByRole('button', { name: 'Preview' }).click();
  await page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: 'v1', exact: true }) })
    .getByRole('cell', { name: 'Archive' })
    .waitFor();
  await screenshot('lifecycle-preview');

  await page.getByRole('radio', { name: 'Select rule 1' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit lifecycle rule' });
  await editDialog.getByRole('spinbutton', { name: 'Image count' }).fill('2');
  await editDialog.getByRole('button', { name: /^Rule action/ }).click();
  await page.getByRole('option', { name: 'Expire' }).click();
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  await expectText('Lifecycle rule 1 was updated.');
  await page.getByRole('button', { name: 'Preview' }).click();
  await expectText('No matching images');

  await page.getByRole('button', { name: 'Edit JSON' }).click();
  await screenshot('edit-lifecycle-json');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expectText(`The lifecycle policy of ${repositoryName} was saved.`);
  await openPage(`${repositoryPath}?tab=summary`);
  await page.getByRole('link', { name: '1 rule', exact: true }).click();
  await page.getByRole('radio', { name: 'Select rule 1' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText('Lifecycle rule 1 was deleted.');
  await expectText('No lifecycle policy');
}

async function cleanUp() {
  await api('DELETE', repositoryApi);
}

await runSmoke({
  name: 'ecr-policies',
  warmUpPaths: ['/ecr/private-registry/repositories/create', '/ecr/private-registry/repositories'],
  walk,
  cleanUp,
});
