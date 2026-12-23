// Browser smoke test for the pull through cache rules and the repository creation templates of the
// private registry. It makes a rule for a public registry, one for Docker Hub with a secret and a
// template, and deletes everything it makes.
// Usage: node scripts/smoke/ecr-registry-cache.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FEATURES_PATH = '/ecr/private-registry/features-settings';
const RULES_PATH = `${FEATURES_PATH}/pull-through-cache`;
const suffix = uniqueSuffix();
// A cache prefix has at most 30 characters
const publicPrefix = `lc-ecr-p-${suffix}`;
const hubPrefix = `lc-ecr-h-${suffix}`;
const secretNames = ['a', 'b'].map((letter) => `ecr-pullthroughcache/lc-ecr-${letter}-${suffix}`);

async function walk(smoke) {
  const { page, log, openPage, screenshot, expectText, chooseOption } = smoke;
  const { setEditorText, confirmDeletion } = smoke;
  for (const name of secretNames) {
    await api('POST', '/secretsmanager/secrets', {
      name,
      secretString: '{"username":"nobody","accessToken":"none"}',
    });
  }

  log('Add and validate a rule for ECR Public');
  await openPage(FEATURES_PATH);
  await page.getByRole('link', { name: 'View pull through cache' }).click();
  await page.getByRole('link', { name: 'Add rule' }).first().click();
  await page.getByRole('textbox', { name: 'Cache repository prefix' }).fill(publicPrefix);
  await screenshot('add-public-rule');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await expectText(`Successfully added cache rule ${publicPrefix}.`);
  await page.getByRole('radio', { name: `Select ${publicPrefix}` }).click();
  await page.getByRole('button', { name: 'Validate' }).click();
  await expectText(`Cache rule ${publicPrefix} is valid: ECR can reach public.ecr.aws.`);

  log('Add a rule for Docker Hub, which needs a secret');
  await openPage(`${RULES_PATH}/create`);
  await chooseOption(/^Upstream registry/, /Docker Hub/);
  await chooseOption(/^AWS secret/, secretNames[0]);
  await page.getByRole('textbox', { name: 'Cache repository prefix' }).fill(hubPrefix);
  await page.getByRole('radio', { name: 'A specific namespace' }).click();
  await page.getByRole('textbox', { name: 'Upstream repository prefix' }).fill('library');
  await screenshot('add-docker-hub-rule');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await expectText(`Successfully added cache rule ${hubPrefix}.`);
  await page.getByRole('radio', { name: `Select ${hubPrefix}` }).click();
  await page.getByRole('button', { name: 'Validate' }).click();
  await expectText(`Cache rule ${hubPrefix} is not valid`);
  await screenshot('cache-rules');

  log('Change the secret, and delete the rule');
  await page.getByRole('button', { name: 'Edit credentials' }).click();
  const dialog = page.getByRole('dialog');
  // The table behind the dialog has a column with the same name
  await dialog.getByRole('button', { name: /^AWS secret/ }).click();
  await page.getByRole('option', { name: secretNames[1] }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectText(`Successfully updated the credentials of cache rule ${hubPrefix}.`);
  await page.getByRole('link', { name: secretNames[1] }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText(`Cache rule ${hubPrefix} was deleted.`);

  log('Create a repository creation template for the cached repositories');
  await openPage(FEATURES_PATH);
  await screenshot('features-settings');
  await page.getByRole('link', { name: 'View repository creation templates' }).click();
  await page.getByRole('link', { name: 'Create template' }).first().click();
  await page.getByRole('textbox', { name: 'Prefix', exact: true }).fill(publicPrefix);
  await page.getByRole('textbox', { name: 'Description - optional' }).fill('Cached images');
  await page.getByRole('radio', { name: /^Immutable/ }).click();
  await page.getByRole('textbox', { name: 'Immutable tag exclusions' }).fill('latest*');
  await page.getByRole('radio', { name: 'AWS KMS', exact: true }).click();
  await setEditorText('{"Version":"2012-10-17","Statement":[]}');
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('team');
  await page.getByPlaceholder('Enter value').fill('smoke');
  await screenshot('create-template');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expectText(`Successfully created creation template ${publicPrefix}.`);
  await page.getByRole('gridcell', { name: 'Immutable + Exclusions' }).waitFor();
  await screenshot('templates');

  log('Edit and delete the template');
  await page.getByRole('link', { name: publicPrefix }).click();
  await page.getByRole('radio', { name: /^Mutable/ }).click();
  await page.getByRole('button', { name: 'Remove filter latest*' }).click();
  await page.getByRole('radio', { name: /^AES-256/ }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expectText(`Successfully updated creation template ${publicPrefix}.`);
  await page.getByRole('gridcell', { name: 'AES-256' }).waitFor();
  await page.getByRole('radio', { name: `Select ${publicPrefix}` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await expectText(`Creation template ${publicPrefix} was deleted.`);
}

async function cleanUp() {
  for (const prefix of [publicPrefix, hubPrefix]) {
    await api('DELETE', `/ecr/registry/cache-rules/${prefix}`);
  }
  await api('DELETE', `/ecr/registry/creation-templates/${publicPrefix}`);
  for (const name of secretNames) {
    await api('DELETE', `/secretsmanager/secrets/${encodeURIComponent(name)}?force=true`);
  }
}

await runSmoke({
  name: 'ecr-registry-cache',
  warmUpPaths: [RULES_PATH, `${RULES_PATH}/create`],
  walk,
  cleanUp,
});
