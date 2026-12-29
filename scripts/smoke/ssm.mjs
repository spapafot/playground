// Browser smoke test for Parameter Store: creates a String and a SecureString with policies, edits
// both, moves a label, changes tags, filters the list, reads a public parameter and deletes.
// Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/ssm.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const root = `/f3-ssm/smoke-${uniqueSuffix()}`;
const urlName = `${root}/app/api.url`;
const secretName = `${root}/app/secret`;
const PLAIN_SECRET = 'smoke-plain-secret';
const PUBLIC_NAME = '/aws/service/global-infrastructure/regions/us-east-1/longName';

const parameterPath = (name, page = 'overview') =>
  `/ssm/parameters/${encodeURIComponent(name)}/${page}`;

await runSmoke({
  name: 'ssm',
  warmUpPaths: [
    '/ssm/parameters',
    '/ssm/parameters/create',
    '/ssm/parameters/manage-settings',
    parameterPath(PUBLIC_NAME),
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption }) {
    const valueBox = page.getByRole('textbox', { name: 'Value', exact: true });
    const dialog = page.getByRole('dialog');

    async function openCreateForm(name) {
      await openPage('/ssm/parameters/create');
      await page.getByRole('combobox', { name: 'Name' }).fill(name);
    }

    async function submitCreate() {
      await page.getByRole('button', { name: 'Create parameter' }).click();
    }

    log('Show the errors of an empty form');
    await openPage('/ssm/parameters');
    await screenshot('list');
    await page.getByRole('button', { name: 'Create parameter' }).first().click();
    await page.getByRole('combobox', { name: 'Name' }).waitFor();
    await screenshot('create-string');
    await submitCreate();
    await expectText('Enter a value.');

    log(`Create ${urlName}`);
    await page.getByRole('combobox', { name: 'Name' }).fill(urlName);
    await valueBox.fill('https://example.com/v1');
    await page.getByRole('button', { name: 'Add tag' }).click();
    await page.getByPlaceholder('Enter key').fill('team');
    await page.getByPlaceholder('Enter value').fill('web');
    await submitCreate();
    await expectText(`Parameter ${urlName} was created.`);

    log(`Create ${secretName} with a policy`);
    await openCreateForm(secretName);
    await page.getByRole('radio', { name: /^Advanced/ }).check();
    await page.getByRole('radio', { name: /^SecureString/ }).check();
    await valueBox.fill(PLAIN_SECRET);
    await page.getByRole('radio', { name: 'Relative time' }).check();
    await page.getByRole('textbox', { name: 'Expires in' }).fill('30');
    await chooseOption(/^Expires in Unit/, 'Days');
    await chooseOption(/Policy type/, 'Expiration notification');
    await page.getByRole('textbox', { name: /Policy value/ }).fill('12');
    await screenshot('create-secure-string');
    await submitCreate();
    await expectText(`Parameter ${secretName} was created.`);

    log('Show the value of the SecureString only on request');
    await openPage(parameterPath(secretName));
    await expectText('Sends an event 12 hours before the expiration');
    if ((await page.content()).includes(PLAIN_SECRET)) throw new Error('The value is not hidden');
    await screenshot('secure-string');
    await page.getByText('Show decrypted value').click();
    await expectText(PLAIN_SECRET);

    log('Change the value, which makes version 2');
    await openPage(parameterPath(urlName, 'edit'));
    await valueBox.fill('https://example.com/v2');
    await screenshot('edit');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`Parameter ${urlName} was updated. Its version is now 2.`);
    await page.getByRole('tab', { name: 'Overview' }).waitFor();
    await expectText('https://example.com/v2');
    await screenshot('overview');

    log('Attach a label to version 1 and move it to version 2');
    await page.getByRole('tab', { name: 'History' }).click();
    for (const version of [1, 2]) {
      await page.getByRole('radio', { name: `Version ${version}` }).click();
      await page.getByRole('button', { name: 'Manage labels' }).click();
      await dialog.getByPlaceholder('Enter a label').fill('prod');
      if (version === 2) await expectText('Moves from version 1.');
      await screenshot(`labels-of-version-${version}`);
      await dialog.getByRole('button', { name: 'Save changes' }).click();
      await expectText(`The labels of version ${version} were saved.`);
      await dialog.waitFor({ state: 'hidden' });
    }
    await screenshot('history');

    log('Change the tags');
    await page.getByRole('tab', { name: 'Tags' }).click();
    await page.getByRole('button', { name: 'Manage tags' }).click();
    await dialog.getByPlaceholder('Enter value').fill('platform');
    await screenshot('manage-tags');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`The tags of ${urlName} were saved.`);
    await expectText('platform');
    await screenshot('tags');

    log('Filter the list by path and by name');
    await openPage('/ssm/parameters');
    const filter = page.getByRole('combobox', { name: 'Filter parameters' });
    await filter.click();
    await screenshot('filter-properties');
    await filter.fill(`Path (recursive) = ${root}`);
    await filter.press('Enter');
    await expectText('2 matches');
    await filter.fill('secret');
    await filter.press('Enter');
    await expectText('1 match');
    await page.getByRole('link', { name: secretName }).waitFor();
    await screenshot('filtered-list');

    log('Read a public parameter');
    await page.getByRole('tab', { name: 'Public parameters' }).click();
    await chooseOption(/^Select a service/, 'global-infrastructure');
    await page
      .getByRole('combobox', { name: /Find public parameters/ })
      .or(page.getByRole('searchbox', { name: /Find public parameters/ }))
      .fill(PUBLIC_NAME);
    await screenshot('public-parameters');
    await page.getByRole('link', { name: PUBLIC_NAME, exact: true }).click();
    await expectText('This is a public parameter.');
    await screenshot('public-parameter');

    log('Open the settings');
    await openPage('/ssm/parameters?tab=settings');
    await expectText('Parameter throughput');
    await screenshot('settings');
    await page.getByRole('link', { name: 'Manage settings' }).click();
    await page.getByRole('button', { name: 'Save settings' }).waitFor();
    await screenshot('manage-settings');

    log('Delete both parameters');
    await openPage('/ssm/parameters');
    await filter.fill(`Path (recursive) = ${root}`);
    await filter.press('Enter');
    await expectText('2 matches');
    await page.getByRole('checkbox', { name: 'Select all parameters' }).check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expectText('Are you sure you want to delete the parameters?');
    await screenshot('delete');
    await dialog.getByRole('button', { name: 'Delete parameters' }).click();
    await expectText('2 parameters were deleted.');
    await expectText('No parameters match the filters.');
  },
  async cleanUp() {
    await api('POST', '/ssm/parameters/delete', { names: [urlName, secretName] }).catch(() => {});
  },
});
