// Browser smoke test for the ECR pages around a repository's images: the lifecycle policy with
// its preview. It imports two small images through the API, so it needs no Docker CLI, and
// deletes everything it makes.
// Usage: node scripts/smoke/ecr-policies.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { ociImageArchive } from '../../apps/api/src/services/ecr/test-archives.ts';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const suffix = uniqueSuffix();
const repositoryName = `lc-ecr-policies-${suffix}`;
const repositoryApi = `/ecr/repositories/${repositoryName}`;
const repositoryPath = `/ecr/private-registry/repositories/${repositoryName}`;

async function importImage(tag) {
  const response = await fetch(`${API_URL}${repositoryApi}/images/import?tag=${tag}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-tar' },
    body: ociImageArchive({ layers: [tag] }).archive,
  });
  if (!response.ok) throw new Error(`The import of ${tag} answered ${response.status}`);
}

async function walk(smoke) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = smoke;

  log('Create, preview, edit and delete lifecycle rules');
  await openPage(`${repositoryPath}?tab=lifecycle`);
  await expectText('No lifecycle policy');
  await page.getByRole('button', { name: 'Create rule' }).first().click();
  const createDialog = page.getByRole('dialog', { name: 'Create lifecycle rule' });
  await createDialog.getByRole('textbox', { name: 'Rule description' }).fill('Keep one image');
  await createDialog.getByRole('button', { name: /^Image status/ }).click();
  await page.getByRole('option', { name: 'Any' }).click();
  await createDialog.getByRole('button', { name: /^Match criteria/ }).click();
  await page.getByRole('option', { name: 'Image count more than' }).click();
  await createDialog.getByRole('spinbutton', { name: 'Image count' }).fill('1');
  await screenshot('create-lifecycle-rule');
  await createDialog.getByRole('button', { name: 'Create rule' }).click();
  await expectText('Lifecycle rule 1 was created.');

  await page.getByRole('button', { name: 'Preview' }).click();
  await page.getByRole('link', { name: 'v1', exact: true }).waitFor();
  await screenshot('lifecycle-preview');

  await page.getByRole('radio', { name: 'Select rule 1' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit lifecycle rule' });
  await editDialog.getByRole('spinbutton', { name: 'Image count' }).fill('2');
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

await api('POST', '/ecr/repositories', { name: repositoryName, tagMutability: 'MUTABLE' });
await importImage('v1');
await importImage('v2');
await runSmoke({
  name: 'ecr-policies',
  warmUpPaths: [`${repositoryPath}?tab=lifecycle`, `${repositoryPath}?tab=summary`],
  walk,
  cleanUp,
});
