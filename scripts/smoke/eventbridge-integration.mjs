// Browser smoke test for EventBridge connections and API destinations, and an API destination
// as a rule target. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/eventbridge-integration.mjs [screenshot directory]
//
// The live tests check that the requests reach an endpoint; this walks the pages.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const keyConnection = `lc-evt-smoke-key-${suffix}`;
const basicConnection = `lc-evt-smoke-basic-${suffix}`;
const destinationName = `lc-evt-smoke-dest-${suffix}`;
const ruleName = `lc-evt-smoke-api-${suffix}`;
const roleName = `lc-evt-smoke-role-${suffix}`;
const ENDPOINT = 'https://example.com/orders/*';

await runSmoke({
  name: 'eventbridge-integration',
  warmUpPaths: [
    '/eventbridge/api-destinations',
    '/eventbridge/api-destinations/create',
    '/eventbridge/api-destinations/lc-evt-missing',
    '/eventbridge/api-destinations/lc-evt-missing/edit',
    '/eventbridge/connections',
    '/eventbridge/connections/create',
    '/eventbridge/connections/lc-evt-missing',
    '/eventbridge/connections/lc-evt-missing/edit',
    '/eventbridge/rules/create',
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) {
    log(`Create connection ${keyConnection} with an API key and a header`);
    await openPage('/eventbridge/connections');
    await page.getByRole('button', { name: 'Create connection' }).first().click();
    await page.getByPlaceholder('Enter connection name').fill(keyConnection);
    await page.getByRole('radio', { name: /^API Key/ }).check();
    await page.getByRole('textbox', { name: 'API key name' }).fill('x-api-key');
    await page.getByLabel('Value', { exact: true }).fill('smoke-key');
    await page.getByRole('button', { name: 'Add parameter' }).click();
    await page.getByRole('textbox', { name: 'Invocation Http Parameters: key 1' }).fill('token');
    await page.getByRole('textbox', { name: 'Invocation Http Parameters: value 1' }).fill('t');
    await page.getByRole('checkbox', { name: 'Value is secret' }).first().check();
    await screenshot('create-connection');
    await page.getByRole('button', { name: 'Create connection', exact: true }).click();
    await expectText(`Connection ${keyConnection} was created successfully.`);
    await expectText('Authorized');
    await page.getByRole('cell', { name: 'Secret', exact: true }).waitFor();
    await screenshot('connection-details');

    log('Change only the description of the connection');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: /Description/ }).fill('Edited by the smoke test');
    await screenshot('edit-connection');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`Connection ${keyConnection} was saved.`);
    await expectText('Edited by the smoke test');
    await expectText('x-api-key');

    log(`Create API destination ${destinationName} with a new Basic connection`);
    await openPage('/eventbridge/api-destinations');
    await page.getByRole('button', { name: 'Create API destination' }).first().click();
    await page.getByPlaceholder('Enter API destination name').fill(destinationName);
    await page.getByPlaceholder('https://example.com/orders/*').fill(ENDPOINT);
    await page.getByRole('radio', { name: 'Create a new connection' }).check();
    await page.getByPlaceholder('Enter connection name').fill(basicConnection);
    await page.getByRole('radio', { name: /^Basic/ }).check();
    await page.getByRole('textbox', { name: 'Username' }).fill('smoke');
    await page.getByLabel('Password', { exact: true }).fill('smoke-password');
    await screenshot('create-api-destination');
    await page.getByRole('button', { name: 'Create API destination', exact: true }).click();
    await expectText(`API destination ${destinationName} was created successfully.`);
    await page.getByRole('link', { name: basicConnection }).waitFor();
    await screenshot('api-destination-details');

    log('Move the API destination to the API key connection');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await chooseOption(/^Connection/, keyConnection);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`API destination ${destinationName} was saved.`);
    await page.getByRole('link', { name: keyConnection }).waitFor();

    log('Offer the API destination as a rule target');
    await openPage('/eventbridge/rules/create');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(ruleName);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await chooseOption(/Target type 1/, 'EventBridge API destination');
    await page.getByRole('combobox', { name: 'API destination' }).click();
    await page.getByRole('option', { name: new RegExp(destinationName) }).click();
    await page.getByRole('textbox', { name: /Path parameters/ }).fill('pending');
    await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
    await screenshot('rule-target');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expectText(`Rule ${ruleName} was created successfully.`);
    await page.getByRole('tab', { name: 'Targets' }).click();
    await page.getByRole('link', { name: destinationName }).first().waitFor();
    await screenshot('rule-details');
    await api('DELETE', `/eventbridge/buses/default/rules/${ruleName}`);

    log(`Deauthorize ${basicConnection}`);
    await openPage('/eventbridge/connections');
    await page
      .getByRole('row', { name: new RegExp(basicConnection) })
      .getByRole('radio')
      .check();
    await page.getByRole('button', { name: 'Deauthorize' }).click();
    await page.getByPlaceholder('confirm').fill('confirm');
    await page.getByRole('dialog').getByRole('button', { name: 'Deauthorize' }).click();
    await expectText(`Connection ${basicConnection} is being deauthorized.`);
    await page
      .getByRole('row', { name: new RegExp(basicConnection) })
      .getByText('Deauthorized')
      .waitFor();
    await screenshot('connections');

    log('Delete the API destination and the connections');
    await openPage(`/eventbridge/api-destinations/${destinationName}`);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await expectText(`API destination ${destinationName} was deleted.`);
    for (const connectionName of [keyConnection, basicConnection]) {
      await openPage(`/eventbridge/connections/${connectionName}`);
      await page.getByRole('button', { name: 'Delete', exact: true }).click();
      await confirmDeletion();
      await expectText(`Connection ${connectionName} was deleted.`);
    }
  },
  async cleanUp() {
    await api('DELETE', `/eventbridge/buses/default/rules/${ruleName}`).catch(() => {});
    await api('DELETE', `/iam/roles/${roleName}`).catch(() => {});
    await api('DELETE', `/eventbridge/api-destinations/${destinationName}`).catch(() => {});
    for (const connectionName of [keyConnection, basicConnection]) {
      await api('DELETE', `/eventbridge/connections/${connectionName}`).catch(() => {});
    }
  },
});
