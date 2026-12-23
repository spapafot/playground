// Browser smoke test for the private registry's Features & Settings: the registry policy, the
// scanning configuration and the replication rules, with the replication status of an image. A
// registry has one of each setting, so it puts back what it found and deletes everything it makes.
// Usage: node scripts/smoke/ecr-registry.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { ociImageArchive } from '../../apps/api/src/services/ecr/test-archives.ts';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const FEATURES_PATH = '/ecr/private-registry/features-settings';
const OTHER_ACCOUNT_ID = '111122223333';
const suffix = uniqueSuffix();
const repositoryName = `lc-ecr-registry-${suffix}`;
const repositoryApi = `/ecr/repositories/${repositoryName}`;

async function readSetting(name) {
  return (await (await api('GET', `/ecr/registry/${name}`)).json())[name];
}

const policy = await readSetting('policy');
const scanning = await readSetting('scanning');
const replication = await readSetting('replication');

async function saveReplication(rules) {
  const { rules: loaded } = await readSetting('replication');
  await api('PUT', '/ecr/registry/replication', { rules, loaded });
}

async function importImage(tag) {
  const response = await fetch(`${API_URL}${repositoryApi}/images/import?tag=${tag}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-tar' },
    body: ociImageArchive({ layers: [`${suffix} ${tag}`] }).archive,
  });
  if (!response.ok) throw new Error(`The import of ${tag} answered ${response.status}`);
}

async function walk(smoke) {
  const { page, log, openPage, screenshot, expectText, confirmDeletion } = smoke;
  await saveReplication([]);
  if (policy !== null) await api('DELETE', '/ecr/registry/policy', { loaded: policy });
  await api('POST', '/ecr/repositories', { name: repositoryName, tagMutability: 'MUTABLE' });

  log('Open Features & Settings from the side navigation');
  await openPage('/ecr/private-registry/repositories');
  await page.getByRole('link', { name: 'Features & Settings' }).click();
  await expectText('No registry policy');
  await screenshot('features-settings');

  log('Add, read and delete a registry policy');
  await page.getByRole('link', { name: 'View permissions' }).click();
  await page.getByRole('button', { name: 'Edit policy JSON' }).first().click();
  await screenshot('edit-registry-policy');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully updated the registry policy.');
  await page.getByRole('cell', { name: 'ecr:CreateRepository' }).waitFor();
  await screenshot('registry-permissions');
  await page.getByRole('button', { name: 'Delete policy' }).click();
  await confirmDeletion();
  await expectText('Policy of this registry was deleted.');

  log('Open the scanning form with a filter that was added after the page loaded');
  await openPage(FEATURES_PATH);
  await expectText('Basic scanning');
  await api('PUT', '/ecr/registry/scanning', {
    ...scanning,
    scanType: 'BASIC',
    continuousScanFilters: [],
    scanOnPushFilters: ['lc-ecr-elsewhere'],
    loaded: await readSetting('scanning'),
  });
  await page.getByRole('link', { name: 'Edit scanning configuration' }).click();
  await page.getByRole('button', { name: 'Remove filter lc-ecr-elsewhere' }).waitFor();

  log('Scan one repository on push with a registry filter');
  await openPage(`${FEATURES_PATH}/scanning/edit`);
  await page.getByRole('radio', { name: /^Enhanced scanning/ }).click();
  await screenshot('edit-scanning-enhanced');
  await page.getByRole('radio', { name: /^Basic scanning/ }).click();
  const allRepositories = page.getByRole('checkbox', { name: 'Scan on push all repositories' });
  if (await allRepositories.isChecked()) await allRepositories.click();
  await page.getByRole('textbox', { name: 'Scan on push filters' }).fill(repositoryName);
  await page.getByRole('button', { name: 'Add filter' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully updated the scanning configuration.');
  await openPage(`/ecr/private-registry/repositories/${repositoryName}?tab=summary`);
  await expectText('Scan on push');

  log('Create a replication rule, and see an image replicated');
  await openPage(`${FEATURES_PATH}/replication`);
  await page.getByRole('button', { name: 'Create rule' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create replication rule' });
  await dialog.getByRole('button', { name: /Destination Region 1/ }).click();
  await page.getByRole('option', { name: /eu-west-1/ }).click();
  // Another account: a copy in this account's other Region would stay, as Playground can't see it
  await dialog.getByRole('textbox', { name: /Account ID 1/ }).fill(OTHER_ACCOUNT_ID);
  await dialog.getByRole('textbox', { name: 'Repository filters - optional' }).fill(repositoryName);
  await screenshot('create-replication-rule');
  await dialog.getByRole('button', { name: 'Create rule' }).click();
  await expectText('Successfully created the replication rule.');
  await page
    .getByRole('gridcell', { name: `Europe (Ireland) eu-west-1, account ${OTHER_ACCOUNT_ID}` })
    .waitFor();
  await screenshot('replication-rules');
  await importImage('v1');
  await openPage(`/ecr/private-registry/repositories/${repositoryName}`);
  await page.getByRole('link', { name: 'v1', exact: true }).click();
  await page.getByRole('cell', { name: 'Complete', exact: true }).waitFor();
  await screenshot('image-replication-status');

  log('Edit and delete the replication rule');
  await openPage(`${FEATURES_PATH}/replication`);
  await page.getByRole('radio', { name: 'Select rule 1' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit replication rule 1' });
  await editDialog.getByRole('button', { name: `Remove filter ${repositoryName}` }).click();
  await editDialog.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully updated the replication rule.');
  await page.getByRole('gridcell', { name: 'All repositories' }).waitFor();
  await page.getByRole('radio', { name: 'Select rule 1' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText('Replication rule 1 was deleted.');
  await expectText('No replication rules');
}

async function cleanUp() {
  await api('DELETE', repositoryApi);
  const loaded = await readSetting('scanning');
  await api('PUT', '/ecr/registry/scanning', { ...scanning, loaded });
  await saveReplication(replication.rules);
  if (policy !== null) {
    const loaded = await readSetting('policy');
    await api('PUT', '/ecr/registry/policy', { policy, loaded });
  }
}

await runSmoke({
  name: 'ecr-registry',
  warmUpPaths: [FEATURES_PATH, `${FEATURES_PATH}/replication`],
  walk,
  cleanUp,
});
