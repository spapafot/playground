// Browser smoke test for what CloudFront does to the requests of a distribution: a cache policy
// and a response headers policy, a function with its test, a web ACL, geographic restrictions, a
// key group that asks for signed URLs, and access logs in a bucket. Asks the address of the
// distribution after each change. Needs the API, the web dev server and the emulator.
// Usage: node scripts/smoke/cloudfront-delivery.mjs [screenshot directory]
import { createSign, generateKeyPairSync } from 'node:crypto';

import {
  deleteDistributions,
  putObject,
  readApi,
  readDistribution,
  waitForAnswer,
  waitForValue,
  waitUntilDeployed,
} from './lib/cloudfront-edge.mjs';
import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const prefix = `pg-cf-smoke-${uniqueSuffix()}`;
const bucketName = prefix;
const logBucketName = `${prefix}-logs`;
const HOME = 'home of the shop';
const SIGNED_URL_SECONDS = 600;
const FUNCTION_CODE = `function handler(event) {
  var request = event.request;
  console.log('asked for ' + request.uri);
  if (request.uri.endsWith('/')) request.uri += 'index.html';
  return request;
}
`;

async function createDistribution() {
  for (const name of [bucketName, logBucketName]) await api('POST', '/s3/buckets', { name });
  await putObject(bucketName, 'index.html', HOME);
  const { cachePolicies } = await readApi('/cloudfront/policy-options');
  const response = await api('POST', '/cloudfront/distributions', {
    name: prefix,
    description: '',
    tags: {},
    origin: {
      id: 'site',
      kind: 's3',
      domainName: `${bucketName}.s3.us-east-1.amazonaws.com`,
      path: '',
      originAccessControlId: null,
      originAccessIdentity: null,
      customHeaders: [],
      shieldRegion: null,
      connectionAttempts: 3,
      connectionTimeout: 10,
      responseTimeout: 30,
      responseCompletionTimeout: null,
      protocolPolicy: null,
      httpPort: null,
      httpsPort: null,
      sslProtocols: [],
      keepAliveTimeout: null,
      ipAddressType: null,
      httpVersion: null,
    },
    behavior: {
      pathPattern: null,
      targetOriginId: 'site',
      isCompressed: true,
      viewerProtocolPolicy: 'allow-all',
      allowedMethods: ['GET', 'HEAD'],
      cachedMethods: ['GET', 'HEAD'],
      cachePolicyId: cachePolicies.find(({ name }) => name === 'Managed-CachingDisabled').id,
      originRequestPolicyId: null,
      responseHeadersPolicyId: null,
      legacyCache: null,
      isSmoothStreaming: false,
      trustedKeyGroupIds: [],
      trustedSigners: [],
      viewerRequestFunction: null,
      viewerResponseFunction: null,
      originRequestFunction: null,
      originResponseFunction: null,
    },
    grantsOriginAccess: true,
    webAcl: { kind: 'none' },
  });
  const { distribution } = await response.json();
  await waitUntilDeployed(distribution.id);
  return readDistribution(distribution.id);
}

/** A signed URL with a canned policy: the path and its query. */
function signPath(address, path, keyId, privateKey) {
  const url = `http://${address}${path}`;
  const expires = Math.floor(Date.now() / 1000) + SIGNED_URL_SECONDS;
  const policy = `{"Statement":[{"Resource":"${url}","Condition":{"DateLessThan":{"AWS:EpochTime":${expires}}}}]}`;
  const signature = createSign('RSA-SHA1')
    .update(policy)
    .sign(privateKey, 'base64')
    .replaceAll('+', '-')
    .replaceAll('=', '_')
    .replaceAll('/', '~');
  return `${path}?Expires=${expires}&Signature=${signature}&Key-Pair-Id=${keyId}`;
}

/** Deletes every entry of a list whose name has the prefix of this run. */
async function deleteNamed(path, listName, keyOf = ({ id }) => id) {
  const entries = (await readApi(path))[listName];
  for (const entry of entries.filter(({ name }) => name.includes(prefix))) {
    await api('DELETE', `${path}/${keyOf(entry)}`);
  }
}

async function deleteWebAcl(arn) {
  const [name, id] = arn.split('/').slice(-2);
  await api('DELETE', `/waf/web-acls/global/${name}/${id}`);
}

async function deleteBuckets() {
  for (const name of [bucketName, logBucketName]) {
    await api('POST', `/s3/buckets/${name}/empty`);
    await api('DELETE', `/s3/buckets/${name}`);
  }
}

let webAclArn = null;

async function cleanUp() {
  const steps = [
    () => deleteDistributions(prefix),
    () => deleteNamed('/cloudfront/origin-access-controls', 'originAccessControls'),
    () => deleteNamed('/cloudfront/cache-policies', 'cachePolicies'),
    () => deleteNamed('/cloudfront/response-headers-policies', 'responseHeadersPolicies'),
    () => deleteNamed('/cloudfront/functions', 'functions', ({ name }) => name),
    () => deleteNamed('/cloudfront/key-groups', 'keyGroups'),
    () => deleteNamed('/cloudfront/public-keys', 'publicKeys'),
    () => webAclArn && deleteWebAcl(webAclArn),
    deleteBuckets,
  ];
  for (const step of steps) {
    await Promise.resolve(step()).catch((error) => console.warn(`Clean-up: ${error.message}`));
  }
}

await runSmoke({
  name: 'cloudfront-delivery',
  warmUpPaths: ['/cloudfront/policies/cache', '/cloudfront/functions', '/cloudfront/key-groups'],
  cleanUp,
  walk: async ({ page, log, openPage, screenshot, expectText, chooseOption, setEditorText }) => {
    const dialog = page.getByRole('dialog');
    const button = (name) => page.getByRole('button', { name, exact: true });
    const textbox = (name) => page.getByRole('textbox', { name });
    const isHome = ({ status, body }) => status === 200 && body === HOME;
    const isRefused = ({ status }) => status === 403;

    // Here and not before the walk, so that a failure is cleaned up too
    const { id, domainName: address } = await createDistribution();
    const distributionPath = `/cloudfront/distributions/${id}`;
    await waitForAnswer(address, '/index.html', isHome, 'the object of the bucket');

    log('Create a cache policy and a response headers policy');
    await openPage('/cloudfront/policies/cache/create');
    await expectTitle(page, 'Create cache policy | CloudFront');
    await textbox('Name').fill(`${prefix}-cache`);
    await screenshot('create-cache-policy');
    await button('Create').click();
    await expectText(`Cache policy ${prefix}-cache was created.`);
    await openPage('/cloudfront/policies/response-headers/create');
    await textbox('Name').fill(`${prefix}-headers`);
    await button('Add header').click();
    await textbox('Header name 1').fill('X-Shop');
    await textbox('Header value 1').fill('open');
    await screenshot('create-response-headers-policy');
    await button('Create').click();
    await expectText(`Response headers policy ${prefix}-headers was created.`);

    log('Use both in the default behavior');
    await openPage(`${distributionPath}/behaviors/edit`);
    await chooseOption(/^Cache policy/, new RegExp(`^${prefix}-cache`));
    await chooseOption(/^Response headers policy/, new RegExp(`^${prefix}-headers`));
    await screenshot('behavior-policies');
    await button('Save changes').click();
    await expectText('Behavior Default (*) was updated.');
    await waitForAnswer(
      address,
      '/index.html',
      ({ headers, cache }) => headers['x-shop'] === 'open' && cache.startsWith('Hit'),
      'the header of the policy, from the cache',
    );

    log('Write, test and publish a function');
    await openPage('/cloudfront/functions/create');
    await textbox('Function name').fill(prefix);
    await button('Create').click();
    await expectText(`Function ${prefix} was created.`);
    await setEditorText(FUNCTION_CODE);
    await button('Save changes').click();
    await expectText(`The code of ${prefix} was saved.`);
    await page.getByRole('tab', { name: 'Test' }).click();
    await textbox('URL path').fill('/');
    await button('Run test').click();
    await page.getByText('Success', { exact: true }).waitFor();
    await expectText('asked for /');
    await screenshot('function-test');
    await page.getByRole('tab', { name: 'Publish' }).click();
    await button('Publish function').click();
    await expectText(`Function ${prefix} was published to the live stage.`);

    log('Associate the function with the distribution');
    await waitForAnswer(address, '/', isRefused, 'no page for the root');
    await button('Add association').click();
    await dialog.getByRole('button', { name: /^Distribution/ }).click();
    await page.getByRole('option', { name: new RegExp(id) }).click();
    await dialog.getByRole('button', { name: /^Cache behavior/ }).click();
    await page.getByRole('option', { name: /^Default/ }).click();
    await screenshot('associate-function');
    await dialog.getByRole('button', { name: 'Add association' }).click();
    await expectText(/^The function was associated with/);
    await waitForAnswer(address, '/', isHome, 'the page that the function asks for');

    log('Protect the distribution with a new web ACL');
    await openPage(`${distributionPath}/security/edit`);
    await page.getByRole('radio', { name: /^Enable security protections/ }).check();
    await screenshot('security');
    await button('Save changes').click();
    await expectText(`Web ACL of ${prefix} was updated.`);
    webAclArn = (await readDistribution(id)).webAclArn;
    await expectText('Core protections');
    await waitForAnswer(address, '/', isHome, 'the page behind the web ACL');
    const attack = '/?q=<script>alert(1)</script>';
    await waitForAnswer(address, encodeURI(attack), isRefused, 'a refusal by the web ACL');

    log('Block the United States, where the emulator puts this computer');
    await openPage(`${distributionPath}/restrictions/edit`);
    await page.getByRole('radio', { name: /^Block list/ }).check();
    await chooseOption(/^Countries/, 'United States - US');
    await page.keyboard.press('Escape');
    await screenshot('restrictions');
    await button('Save changes').click();
    await expectText(`Geographic restriction of ${prefix} was updated.`);
    await waitForAnswer(address, '/', isRefused, 'a refusal by country');
    await waitForAnswer(address, '/', isHome, 'the page for a viewer in Greece', {
      'CloudFront-Viewer-Country': 'GR',
    });
    await openPage(`${distributionPath}/restrictions/edit`);
    await page.getByRole('radio', { name: /^No restrictions/ }).check();
    await button('Save changes').click();
    await expectText(`Geographic restriction of ${prefix} was updated.`);
    await waitForAnswer(address, '/', isHome, 'the page without a restriction');

    log('Create a public key and a key group');
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    await openPage('/cloudfront/public-keys/create');
    await textbox('Name').fill(prefix);
    await textbox('Key').fill(publicKey.export({ type: 'spki', format: 'pem' }));
    await expectText('RSA 2048');
    await screenshot('create-public-key');
    await button('Create public key').click();
    await expectText(`Public key ${prefix} was created.`);
    await openPage('/cloudfront/key-groups/create');
    await textbox('Name').fill(prefix);
    await chooseOption(/^Public keys/, new RegExp(prefix));
    await page.keyboard.press('Escape');
    await screenshot('create-key-group');
    await button('Create key group').click();
    await expectText(`Key group ${prefix} was created.`);

    log('Ask for signed URLs');
    await openPage(`${distributionPath}/behaviors/edit`);
    const restriction = page.getByRole('radiogroup', { name: /^Restrict viewer access/ });
    await restriction.getByRole('radio', { name: 'Yes' }).check();
    await chooseOption(/^Trusted key groups/, new RegExp(prefix));
    await page.keyboard.press('Escape');
    await screenshot('restrict-viewer-access');
    await button('Save changes').click();
    await expectText('Behavior Default (*) was updated.');
    await waitForAnswer(address, '/index.html', isRefused, 'a refusal without a signature');
    const { publicKeys } = await readApi('/cloudfront/public-keys');
    const keyId = publicKeys.find(({ name }) => name === prefix).id;
    const signedPath = signPath(address, '/index.html', keyId, privateKey);
    await waitForAnswer(address, signedPath, isHome, 'the page for a signed URL');

    log('Send the access logs to a bucket');
    await openPage(`${distributionPath}?tab=logging`);
    await button('Add').click();
    await page.getByRole('menuitem', { name: 'Amazon S3', exact: true }).click();
    // The table before has a resize button that is called Destination too
    await page.getByRole('heading', { name: /^Add Amazon S3 destination/ }).waitFor();
    await chooseOption(/^Destination/, logBucketName);
    await textbox(/^Prefix/).fill('site');
    await screenshot('add-log-destination');
    await button('Add destination').click();
    await expectText(`Log destination ${logBucketName}/site was created.`);
    await expectText('36 fields');
    await screenshot('logging');
    await waitForAnswer(address, '/index.html', isRefused, 'a refusal to log');
    await waitForValue('a log file in the bucket', async () => {
      const listing = await readApi(`/s3/buckets/${logBucketName}/objects?prefix=site/`);
      return JSON.stringify(listing).includes('AWSLogs');
    });
  },
});
