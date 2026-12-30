// Browser smoke test for CloudFront: a distribution for a private bucket through the create
// wizard, the settings, a second origin with an origin group, behaviors and their order, an error
// page, an invalidation, tags, an origin access control, and disable and delete. Asks the address
// of the distribution after each change. Needs the API, the web dev server and the emulator.
// Usage: node scripts/smoke/cloudfront.mjs [screenshot directory]
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const prefix = `pg-cf-smoke-${uniqueSuffix()}`;
const bucketName = prefix;
const secondBucketName = `${prefix}-2`;
const controlName = `${prefix}-control`;
const ANSWER_TIMEOUT_MS = 60_000;
const ANSWER_POLL_MS = 500;
const DISTRIBUTION_PATH = /\/cloudfront\/distributions\/(E[0-9A-Z]+)$/;

async function readApi(apiPath) {
  return (await api('GET', apiPath)).json();
}

async function readDistribution(id) {
  return (await readApi(`/cloudfront/distributions/${id}`)).distribution;
}

async function putObject(bucket, key, text) {
  const response = await fetch(
    `${API_URL}/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`,
    { method: 'PUT', headers: { 'Content-Type': 'text/html' }, body: text },
  );
  if (!response.ok) throw new Error(`Upload of ${key} answered ${response.status}`);
}

/** Asks the distribution as a client on this machine, which sends no Origin header. */
function ask(address, path) {
  return new Promise((resolve, reject) => {
    http
      .get(`http://${address}${path}`, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode, body, cache: response.headers['x-cache'] ?? '' }),
        );
      })
      .on('error', reject);
  });
}

/** A change reaches the edge a moment after the emulator has accepted it. */
async function waitForAnswer(address, path, isExpected, what) {
  const deadline = Date.now() + ANSWER_TIMEOUT_MS;
  let last = 'nothing';
  while (Date.now() < deadline) {
    try {
      const answer = await ask(address, path);
      if (isExpected(answer)) return;
      last = `${answer.status} ${answer.cache} ${answer.body.slice(0, 80)}`;
    } catch (error) {
      last = error.message;
    }
    await sleep(ANSWER_POLL_MS);
  }
  throw new Error(`${path} didn't answer with ${what}. Last answer: ${last}`);
}

async function waitUntilDeployed(id) {
  const deadline = Date.now() + ANSWER_TIMEOUT_MS;
  while ((await readDistribution(id)).status !== 'Deployed') {
    if (Date.now() > deadline) throw new Error(`Distribution ${id} is still being deployed`);
    await sleep(ANSWER_POLL_MS);
  }
}

/** Finds what the run made by its name, so that it also finds what a failed step left. */
async function deleteDistributions() {
  const { distributions } = await readApi('/cloudfront/distributions');
  for (const { id, isEnabled } of distributions.filter(({ name }) => name?.startsWith(prefix))) {
    if (isEnabled) {
      await api('PUT', `/cloudfront/distributions/${id}/state`, { isEnabled: false });
      await waitUntilDeployed(id);
    }
    await api('DELETE', `/cloudfront/distributions/${id}`);
  }
}

async function deleteAccessControls() {
  const { originAccessControls } = await readApi('/cloudfront/origin-access-controls');
  for (const { id } of originAccessControls.filter(({ name }) => name.includes(prefix))) {
    await api('DELETE', `/cloudfront/origin-access-controls/${id}`);
  }
}

async function deleteBuckets() {
  for (const name of [bucketName, secondBucketName]) {
    await api('POST', `/s3/buckets/${name}/empty`);
    await api('DELETE', `/s3/buckets/${name}`);
  }
}

async function cleanUp() {
  for (const step of [deleteDistributions, deleteAccessControls, deleteBuckets]) {
    await step().catch((error) => console.warn(`Clean-up: ${error.message}`));
  }
}

function assertEqual(actual, expected, what) {
  const [actualText, expectedText] = [actual, expected].map((value) => JSON.stringify(value));
  if (actualText !== expectedText) {
    throw new Error(`${what}: expected ${expectedText}, got ${actualText}`);
  }
}

async function createBuckets() {
  for (const name of [bucketName, secondBucketName]) await api('POST', '/s3/buckets', { name });
  await putObject(bucketName, 'index.html', 'home of the first bucket');
  await putObject(bucketName, 'missing.html', 'nothing is here');
  await putObject(secondBucketName, 'docs/index.html', 'docs of the second bucket');
}

await runSmoke({
  name: 'cloudfront',
  warmUpPaths: [
    '/cloudfront/distributions',
    '/cloudfront/distributions/create',
    '/cloudfront/origin-access',
  ],
  cleanUp,
  walk: async ({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) => {
    const dialog = page.getByRole('dialog');
    // Exact, because the Info link beside a title has the title in its name
    const button = (name) => page.getByRole('button', { name, exact: true });
    const textbox = (name) => page.getByRole('textbox', { name });
    const domainOf = (bucket) => `${bucket}.s3.us-east-1.amazonaws.com`;

    // Here and not before the walk, so that a failure is cleaned up too
    await createBuckets();

    log('Create an origin access control');
    await openPage('/cloudfront/origin-access');
    await expectTitle(page, 'Origin access | CloudFront');
    await button('Create control setting').first().click();
    await dialog.getByRole('textbox', { name: 'Name' }).fill(controlName);
    await screenshot('create-access-control');
    await dialog.getByRole('button', { name: 'Create', exact: true }).click();
    await expectText(`Origin access control ${controlName} was created.`);

    log('Create a distribution for a private bucket');
    await openPage('/cloudfront/distributions/create');
    await textbox(/^Distribution name/).fill(prefix);
    await button('Next').click();
    await page.getByRole('combobox', { name: /^S3 origin/ }).fill(bucketName);
    await page
      .getByRole('option', { name: new RegExp(`^${bucketName}(?!-2)`) })
      .first()
      .click();
    await screenshot('specify-origin');
    await button('Next').click();
    await expectText(/^Because you granted CloudFront access/);
    await screenshot('review');
    await button('Create distribution').click();
    await expectText(`Distribution ${prefix} was created.`);
    await page.waitForURL(DISTRIBUTION_PATH);
    const id = DISTRIBUTION_PATH.exec(new URL(page.url()).pathname)[1];
    const distributionPath = `/cloudfront/distributions/${id}`;
    await waitUntilDeployed(id);
    const { domainName: address } = await readDistribution(id);
    await waitForAnswer(address, '/', ({ status }) => status === 301, 'a redirect to HTTPS');

    log('Allow HTTP in the default behavior');
    await openPage(`${distributionPath}?tab=behaviors`);
    await page.getByRole('radio', { name: 'Select Default (*)' }).click();
    await button('Edit').click();
    await page.getByRole('radio', { name: 'HTTP and HTTPS' }).click();
    await screenshot('edit-behavior');
    await button('Save changes').click();
    await expectText('Behavior Default (*) was updated.');
    const isHome = ({ status, body }) => status === 200 && body === 'home of the first bucket';
    await waitForAnswer(address, '/index.html', isHome, 'the object of the private bucket');

    log('Set the default root object');
    await openPage(`${distributionPath}/edit`);
    await textbox(/^Default root object/).fill('index.html');
    await screenshot('edit-settings');
    await button('Save changes').click();
    await expectText(`Distribution ${id} was updated.`);
    await waitForAnswer(address, '/', isHome, 'the default root object');
    await screenshot('general');

    log('Add the second bucket and apply its policy');
    await openPage(`${distributionPath}/origins/create`);
    await page.getByRole('combobox', { name: /^Origin domain/ }).fill(domainOf(secondBucketName));
    await textbox('Name').fill('docs');
    await chooseOption(/^Origin access control/, new RegExp(controlName));
    await screenshot('create-origin');
    await button('Create origin').click();
    await expectText('Origin docs was created.');
    await expectText('The S3 bucket policy needs to be updated');
    await screenshot('bucket-policy');
    await button('Update bucket policy').click();
    await expectText(`The policy of the bucket ${secondBucketName} was updated.`);

    log('Create an origin group of both buckets');
    await button('Create origin group').first().click();
    await textbox('Name').fill('both');
    await chooseOption(/^Primary origin/, /^docs/);
    await chooseOption(/^Secondary origin/, new RegExp(bucketName));
    await page.getByRole('checkbox', { name: /403/ }).check();
    await page.getByRole('checkbox', { name: /404/ }).check();
    await screenshot('create-origin-group');
    await button('Create origin group').click();
    await expectText('Origin group both was created.');

    log('Create two behaviors and change their order');
    for (const [pattern, target] of [
      ['/docs/*', /^docs/],
      ['/*.html', /^both/],
    ]) {
      await openPage(`${distributionPath}/behaviors/create`);
      await textbox(/^Path pattern/).fill(pattern);
      await chooseOption(/^Origin and origin groups/, target);
      await page.getByRole('radio', { name: 'HTTP and HTTPS' }).click();
      await chooseOption(/^Cache policy/, /^CachingOptimized(?!For)/);
      await button('Create behavior').click();
      await expectText(`Behavior ${pattern} was created.`);
    }
    await page.getByRole('radio', { name: 'Select /*.html' }).click();
    await button('Move up').click();
    await screenshot('behavior-order');
    await button('Save').click();
    await expectText('The order of the behaviors was saved.');
    const { behaviors } = await readDistribution(id);
    assertEqual(
      behaviors.map(({ pathPattern }) => pathPattern),
      ['/*.html', '/docs/*', null],
      'Order of the behaviors',
    );
    const isDocs = ({ status, body }) => status === 200 && body === 'docs of the second bucket';
    await waitForAnswer(address, '/docs/index.html', isDocs, 'the object of the second bucket');

    log('Create an error page');
    await openPage(`${distributionPath}/errors/create`);
    await chooseOption(/^HTTP error code/, /^403/);
    await page.getByRole('radio', { name: 'Yes', exact: true }).click();
    await textbox(/^Response page path/).fill('/missing.html');
    await chooseOption(/^HTTP Response code/, /^404/);
    await screenshot('create-error-response');
    await button('Create custom error response').click();
    await expectText('Custom error response 403 was created.');
    const isErrorPage = ({ status, body }) => status === 404 && body === 'nothing is here';
    await waitForAnswer(address, '/nowhere', isErrorPage, 'the error page');

    log('Invalidate an object that is in the cache');
    await waitForAnswer(address, '/', ({ cache }) => cache.startsWith('Hit'), 'a cached answer');
    await putObject(bucketName, 'index.html', 'new home');
    await openPage(`${distributionPath}/invalidations/create`);
    await textbox(/^Object paths to invalidate/).fill('/*');
    await button('Create invalidation').click();
    await page.getByText('Completed', { exact: true }).waitFor();
    await expectText('/*');
    await screenshot('invalidation');
    await waitForAnswer(address, '/', ({ body }) => body === 'new home', 'the new object');

    log('Add a tag');
    await openPage(`${distributionPath}?tab=tags`);
    await button('Manage tags').click();
    await dialog.getByRole('button', { name: 'Add new tag' }).click();
    await dialog.getByRole('textbox', { name: 'Key' }).last().fill('team');
    await dialog
      .getByRole('textbox', { name: /^Value/ })
      .last()
      .fill('web');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expectText('The tags were updated.');
    assertEqual((await readDistribution(id)).tags, { Name: prefix, team: 'web' }, 'Tags');

    log('Delete a behavior');
    await openPage(`${distributionPath}?tab=behaviors`);
    await page.getByRole('radio', { name: 'Select /docs/*' }).click();
    await button('Delete').last().click();
    await confirmDeletion();
    await expectText('Behavior /docs/* was deleted.');

    log('Disable and delete the distribution');
    await openPage('/cloudfront/distributions');
    await page.getByRole('radio', { name: `Select ${id}` }).click();
    await screenshot('distributions');
    await button('Disable').click();
    await dialog.getByRole('button', { name: 'Disable', exact: true }).click();
    await expectText(`Distribution ${id} was disabled.`);
    await dialog.waitFor({ state: 'hidden' });
    await waitUntilDeployed(id);
    await button('Delete').click();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expectText(`Distribution ${id} was deleted.`);

    log('Delete the origin access control');
    await openPage('/cloudfront/origin-access');
    await page.getByRole('radio', { name: `Select ${controlName}` }).click();
    await button('Delete').click();
    await confirmDeletion();
    await expectText(`Origin access control ${controlName} was deleted.`);
  },
});
