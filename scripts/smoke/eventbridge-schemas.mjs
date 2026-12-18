// Browser smoke test for the EventBridge schema registry: AWS event schemas with their export
// and code bindings, and a registry of its own with a schema, its versions and its deletion.
// Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/eventbridge-schemas.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const registryName = `lc-evt-smoke-reg-${suffix}`;
const schemaName = `lc-evt.smoke@OrderPlaced`;
const AWS_SCHEMA = 'aws.ec2@EC2InstanceStateChangeNotification';
const ZIP_SIGNATURE = 'PK';

await runSmoke({
  name: 'eventbridge-schemas',
  warmUpPaths: [
    '/eventbridge/schemas',
    '/eventbridge/schemas/create',
    '/eventbridge/schemas/lc-evt-missing/lc-evt-missing',
    '/eventbridge/schemas/lc-evt-missing/lc-evt-missing/edit',
  ],
  async walk({
    page,
    log,
    openPage,
    screenshot,
    expectText,
    chooseOption,
    setEditorText,
    confirmDeletion,
  }) {
    log('Find an AWS event schema');
    await openPage('/eventbridge/schemas');
    await page.getByRole('searchbox').first().fill('EC2InstanceStateChange');
    await page.getByRole('link', { name: AWS_SCHEMA }).click();
    await expectText('OpenAPI 3.0');
    await screenshot('aws-schema');

    log('Export it as JSON Schema');
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByLabel('Exported schema').getByText('draft-04').first().waitFor();
    await screenshot('export');
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();

    log('Generate its Python code bindings and download them');
    await page.getByRole('button', { name: 'Download code bindings' }).click();
    await chooseOption(/Code binding language/, 'Python 3.6+');
    await page.getByRole('button', { name: 'Generate' }).click();
    const download = page.getByRole('dialog').getByRole('link', { name: 'Download' });
    await download.waitFor();
    await screenshot('code-bindings');
    const response = await page.request.get(
      new URL(await download.getAttribute('href'), page.url()).href,
    );
    const body = await response.body();
    if (!response.ok() || body.subarray(0, ZIP_SIGNATURE.length).toString() !== ZIP_SIGNATURE) {
      throw new Error(`The code bindings are not a zip file (${response.status()})`);
    }
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

    log(`Create registry ${registryName}`);
    await openPage('/eventbridge/schemas');
    await page.getByRole('tab', { name: 'Custom schema registry' }).click();
    await page.getByRole('button', { name: 'Create registry' }).click();
    const registryDialog = page.getByRole('dialog');
    await registryDialog.getByPlaceholder('Enter registry name').fill(registryName);
    await registryDialog.getByRole('textbox', { name: /Description/ }).fill('Smoke test events');
    await screenshot('create-registry');
    await registryDialog.getByRole('button', { name: 'Create', exact: true }).click();
    await expectText(`Registry ${registryName} was created successfully.`);
    await expectText('Smoke test events');

    log(`Create schema ${schemaName} from an example event`);
    await page.getByRole('button', { name: 'Create schema' }).first().click();
    await page.getByPlaceholder('Enter schema name').fill(schemaName);
    await page.getByRole('radio', { name: /Discover from an event/ }).check();
    await page.getByRole('button', { name: 'Discover schema' }).click();
    await expectText('orderId');
    await screenshot('create-schema');
    await page.getByRole('button', { name: 'Create schema', exact: true }).click();
    await expectText(`Schema ${schemaName} was created successfully.`);
    await expectText('Version 1');

    log('Save a changed definition as version 2');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expectText('A changed definition is saved as version 2.');
    await setEditorText(
      JSON.stringify({
        openapi: '3.0.0',
        info: { version: '1.0.0', title: 'OrderPlaced' },
        paths: {},
        components: {
          schemas: {
            OrderPlaced: { type: 'object', properties: { orderNumber: { type: 'string' } } },
          },
        },
      }),
    );
    await screenshot('edit-schema');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`Schema ${schemaName} was saved as version 2.`);
    await expectText('orderNumber');
    await screenshot('schema-version-2');

    log('Delete version 1');
    await chooseOption(/^Version Version/, 'Version 1');
    await expectText('orderId');
    await page.getByRole('button', { name: 'Delete version' }).click();
    await confirmDeletion();
    await expectText('Schema version 1 was deleted.');
    await expectText('orderNumber');

    log('Delete the schema, then the registry');
    await page.getByRole('button', { name: 'Delete schema' }).click();
    await confirmDeletion();
    await expectText(`Schema ${schemaName} was deleted.`);
    await expectText('This registry has no schemas yet.');
    await page.getByRole('button', { name: 'Delete registry' }).click();
    await confirmDeletion();
    await expectText(`Registry ${registryName} was deleted.`);
  },
  async cleanUp() {
    const registryPath = `/eventbridge/schema-registries/${registryName}`;
    await api('DELETE', `${registryPath}/schemas/${encodeURIComponent(schemaName)}`).catch(
      () => {},
    );
    await api('DELETE', registryPath).catch(() => {});
  },
});
