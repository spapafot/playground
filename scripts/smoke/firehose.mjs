// Browser smoke test for Amazon Data Firehose: a stream with a Lambda function that changes the demo
// data on its way to a bucket, every edit page, the graphs, a stream to an HTTP endpoint, one that
// reads a Kinesis data stream, and the deletion. All three have to deliver. Uses the installed
// Microsoft Edge.
// Needs the emulator, the API and the web dev server running.
// Usage: node scripts/smoke/firehose.mjs [screenshot-dir]
// Env: PLAYGROUND_WEB_URL, PLAYGROUND_API_URL, and EMULATOR_DIR and EMULATOR_ENDPOINT for the record
// in the data stream, which an application would write.
import { Buffer } from 'node:buffer';
import { PutRecordCommand } from '@aws-sdk/client-kinesis';

import { expectTitle } from './lib/expect-title.mjs';
import { createKinesisClient } from './lib/kinesis-client.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const LIST = '/firehose/streams';
const CREATE = `${LIST}/create`;
const DELIVERY_ATTEMPTS = 40;
const RETRY_MS = 500;

const suffix = uniqueSuffix();
const bucket = `pg-fh-${suffix}`;
const functionName = `pg-fh-${suffix}`;
const functionLogGroup = `/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${functionName}`)}`;
const dataStream = `pg-fh-${suffix}`;
const streams = {
  toBucket: `pg-fh-s3-${suffix}`,
  toEndpoint: `pg-fh-http-${suffix}`,
  fromKinesis: `pg-fh-kds-${suffix}`,
};
const pathOf = (streamName) => `${LIST}/details/${streamName}`;

/** Marks the records of a stream, and is also the HTTP endpoint, which logs what it gets. */
const FUNCTION_SOURCE = `const decode = (data) => Buffer.from(data, 'base64').toString();
const mark = (data) =>
  Buffer.from(JSON.stringify({ ...JSON.parse(decode(data)), CLEANED: true })).toString('base64');

export const handler = async (event) => {
  if (event.records) {
    return {
      records: event.records.map(({ recordId, data }) => ({ recordId, result: 'Ok', data: mark(data) })),
    };
  }
  const { requestId, records } = JSON.parse(event.body);
  for (const { data } of records) console.log('received', decode(data));
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId, timestamp: Date.now() }),
  };
};
`;

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function readJson(method, apiPath, body) {
  return (await api(method, apiPath, body)).json();
}

async function setUp() {
  await api('POST', '/s3/buckets', { name: bucket });
  await api('POST', '/kinesis/streams', {
    name: dataStream,
    capacityMode: 'PROVISIONED',
    shardCount: 1,
    maxRecordSizeKib: 1024,
    tags: {},
  });
  await api('POST', '/lambda/functions', {
    functionName,
    runtime: 'nodejs22.x',
    architecture: 'x86_64',
    executionRole: { type: 'create' },
  });
  await api('PUT', `/lambda/functions/${functionName}/code`, {
    files: [{ path: 'index.mjs', content: FUNCTION_SOURCE }],
  });
  const { functionUrl } = await readJson('PUT', `/lambda/functions/${functionName}/url`, {
    authType: 'NONE',
  });
  return functionUrl.functionUrl;
}

/** The service roles of the streams, which the clean-up deletes. */
const createdRoles = new Set();

async function rememberRole(streamName) {
  const response = await api('GET', `/firehose/streams/${streamName}`);
  if (response.ok) createdRoles.add((await response.json()).stream.roleArn.split('/').at(-1));
}

const waitUntilActive = (page) => page.getByText('Active', { exact: true }).first().waitFor();

async function startCreating({ page, openPage, chooseOption }, source, destination, streamName) {
  await openPage(CREATE);
  await chooseOption(/^Source/, source);
  await chooseOption(/^Destination/, destination);
  await page.getByRole('textbox', { name: 'Firehose stream name' }).fill(streamName);
}

async function finishCreating({ page, expectText }, streamName) {
  await page.getByRole('button', { name: 'Create Firehose stream', exact: true }).click();
  await expectText(`Firehose stream ${streamName} is being created.`);
  await page.getByRole('heading', { name: streamName, exact: true }).waitFor();
  await waitUntilActive(page);
  await rememberRole(streamName);
}

async function createStreamToBucket(tools) {
  const { page, log, openPage, screenshot, expectText } = tools;
  await openPage(LIST);
  await screenshot('list');
  await openPage(CREATE);
  await screenshot('create-start');
  await startCreating(tools, /^Direct PUT/, /^Amazon S3/, streams.toBucket);
  await page.getByRole('checkbox', { name: /data transformation/ }).click();
  await page.getByRole('combobox', { name: 'AWS Lambda function' }).click();
  await page.getByRole('option', { name: functionName }).click();
  await page.getByRole('button', { name: 'Browse' }).first().click();
  const browser = page.getByRole('dialog');
  await browser.getByRole('radio', { name: bucket }).click();
  await browser.getByRole('button', { name: 'Choose' }).click();
  await page.getByRole('textbox', { name: /^S3 bucket prefix/ }).fill('orders/');
  await page.getByRole('textbox', { name: /^S3 bucket error output prefix/ }).fill('failed/');
  const options = page.getByRole('button', { name: /^Buffer hints, compression/ });
  await options.click();
  // The first one is that of the transformation
  await page.getByRole('spinbutton', { name: 'Buffer interval' }).nth(1).fill('0');
  await page.getByRole('button', { name: /^Advanced settings/ }).click();
  await screenshot('create-s3');
  await finishCreating(tools, streams.toBucket);
  await expectTitle(page, streams.toBucket);
  await expectText('Enabled');
  log('stream to the bucket created');
}

/** The first object below a prefix: Firehose puts each one into the folder of its hour. */
async function findObject(prefix) {
  const query = `prefix=${encodeURIComponent(prefix)}`;
  const { objects, folders } = await readJson('GET', `/s3/buckets/${bucket}/objects?${query}`);
  if (objects.length > 0) return objects[0].key;
  return folders.length > 0 ? findObject(folders[0].prefix) : null;
}

/** Repeats `find` until it answers something. */
async function waitFor(what, find) {
  for (let attempt = 0; attempt < DELIVERY_ATTEMPTS; attempt += 1) {
    const found = await find();
    if (found) return found;
    await wait(RETRY_MS);
  }
  throw new Error(`Not delivered: ${what}`);
}

/** Waits for the first object below a prefix and checks its text. */
async function expectDelivery(prefix, expected) {
  const key = await waitFor(`an object below ${prefix}`, () => findObject(prefix));
  const query = `key=${encodeURIComponent(key)}`;
  const object = await api('GET', `/s3/buckets/${bucket}/object/download?${query}`);
  const text = await object.text();
  if (!text.includes(expected)) throw new Error(`Unexpected object: ${text.slice(0, 200)}`);
  return key;
}

async function sendDemoData({ page, log, screenshot, expectText }) {
  await page.getByRole('button', { name: /^Test with demo data/ }).click();
  await page.getByRole('button', { name: 'Start sending demo data' }).click();
  await expectText(/Records sent: [1-9]0/);
  await screenshot('demo-data');
  await page.getByRole('button', { name: 'Stop sending demo data' }).click();
  await expectText(
    `You have stopped sending demo data to your Firehose stream ${streams.toBucket}.`,
  );
  const key = await expectDelivery('orders/', '"CLEANED":true');
  log(`demo data changed by the function and delivered as ${key}`);
}

/** Opens the page of a setting, changes it and waits until the stream takes the next change. */
async function edit(tools, streamName, { path, saved, link = 'Edit' }, change) {
  const { page, screenshot, openPage, expectText } = tools;
  await openPage(`${pathOf(streamName)}/configuration`);
  await waitUntilActive(page);
  await page
    .getByRole('link', { name: link })
    .and(page.locator(`[href*="${path}"]`))
    .click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor();
  await change();
  await screenshot(path);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectText(saved);
}

async function changeSettings(tools) {
  const { page, log, expectText, screenshot } = tools;
  const name = streams.toBucket;
  const settings = (label) => `The ${label} of ${name} were saved.`;
  await edit(
    tools,
    name,
    { path: 'edit-transformation', saved: settings('transformation settings') },
    () => page.getByRole('spinbutton', { name: 'Buffer size' }).fill('0.5'),
  );
  await expectText('0.5 MB');
  await edit(
    tools,
    name,
    { path: 'edit-destination', saved: settings('destination settings') },
    async () => {
      await page
        .getByRole('radiogroup', { name: /^New line delimiter/ })
        .getByRole('radio', { name: 'Enabled', exact: true })
        .click();
      await page.getByRole('button', { name: /^Buffer hints, compression/ }).click();
      await page.getByRole('radio', { name: 'GZIP' }).click();
    },
  );
  await expectText('GZIP');
  await edit(tools, name, { path: 'edit-backup', saved: settings('backup settings') }, async () => {
    await page.getByRole('radio', { name: 'Enabled', exact: true }).click();
    await page
      .getByRole('textbox', { name: 'S3 backup bucket', exact: true })
      .fill(`s3://${bucket}`);
    await page.getByRole('textbox', { name: /^S3 backup bucket prefix/ }).fill('source/');
  });
  await expectText('source/');
  await edit(
    tools,
    name,
    { path: 'edit-encryption', saved: `The server-side encryption of ${name} was saved.` },
    () => page.getByRole('checkbox', { name: /^Enable server-side encryption/ }).click(),
  );
  await expectText('AWS owned key');
  await edit(
    tools,
    name,
    { path: 'edit-error-logging', saved: `The error logging of ${name} was saved.` },
    () => page.getByRole('radio', { name: 'Not enabled' }).click(),
  );
  await edit(
    tools,
    name,
    { path: 'edit-service-access', saved: `The service role of ${name} was saved.` },
    () => page.getByRole('radio', { name: 'Create and use a new service role' }).click(),
  );
  await rememberRole(name);
  await edit(
    tools,
    name,
    { path: 'manage-tags', link: 'Manage tags', saved: `The tags of ${name} were saved.` },
    async () => {
      await page.getByRole('button', { name: 'Add new tag' }).click();
      await page.getByRole('textbox', { name: 'Key' }).fill('team');
      await page.getByRole('textbox', { name: /^Value/ }).fill('web');
    },
  );
  await page.getByRole('row', { name: 'team web' }).waitFor();
  await screenshot('configuration');
  log('every setting changed');
}

async function checkMonitoring({ page, log, openPage, screenshot }) {
  await openPage(`${pathOf(streams.toBucket)}/monitoring`);
  await page.getByRole('region', { name: 'Delivery to Amazon S3 success' }).waitFor();
  await screenshot('monitoring');
  log('graphs shown');
}

/** Sends a record to the endpoint, which is the function, and looks for it in its log. */
async function deliverToEndpoint() {
  const record = '{"page":"/shop"}';
  await api('POST', `/firehose/streams/${streams.toEndpoint}/records`, { records: [record] });
  await waitFor('the record to the HTTP endpoint', async () => {
    const response = await api('GET', `${functionLogGroup}/events`);
    // The log group comes with the first line
    if (!response.ok) return false;
    const { events } = await response.json();
    return events.some(({ message }) => message.includes(`received ${record}`));
  });
}

async function createStreamToEndpoint(tools, endpointUrl) {
  const { page, log, screenshot, expectText } = tools;
  await startCreating(tools, /^Direct PUT/, /^HTTP Endpoint/, streams.toEndpoint);
  await page.getByRole('textbox', { name: 'HTTP endpoint URL' }).fill(endpointUrl);
  await page.getByPlaceholder('Enter an access key').fill('smoke-test');
  await page.getByRole('button', { name: 'Add parameter' }).click();
  await page.getByPlaceholder('Enter key').fill('stage');
  await page.getByPlaceholder('Enter value').fill('test');
  await page.getByRole('textbox', { name: 'S3 backup bucket', exact: true }).fill(`s3://${bucket}`);
  await page.getByRole('spinbutton', { name: 'Buffer interval' }).first().fill('0');
  await screenshot('create-http');
  await finishCreating(tools, streams.toEndpoint);
  await page.getByRole('tab', { name: 'Configuration' }).click();
  await expectText('stage: test');
  await screenshot('configuration-http');
  await deliverToEndpoint();
  log('record delivered to the endpoint');
  await edit(
    tools,
    streams.toEndpoint,
    {
      path: 'edit-destination',
      saved: `The destination settings of ${streams.toEndpoint} were saved.`,
    },
    () => page.getByRole('spinbutton', { name: 'Retry duration' }).fill('30'),
  );
  await expectText('30 seconds');
  log('stream to an endpoint created and changed');
}

async function createStreamFromKinesis(tools) {
  const { page, log, openPage, screenshot, chooseOption, expectText } = tools;
  await openPage('/kinesis/data-streams');
  await page.getByRole('radio', { name: `Select ${dataStream}` }).click();
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: /Firehose/ }).click();
  await chooseOption(/^Destination/, /^Amazon S3/);
  await page.getByRole('textbox', { name: 'Firehose stream name' }).fill(streams.fromKinesis);
  await page.getByRole('textbox', { name: 'S3 bucket', exact: true }).fill(`s3://${bucket}`);
  await page.getByRole('textbox', { name: /^S3 bucket prefix/ }).fill('visits/');
  await page.getByRole('button', { name: /^Buffer hints, compression/ }).click();
  await page.getByRole('spinbutton', { name: 'Buffer interval' }).fill('0');
  await page.getByRole('button', { name: /^Advanced settings/ }).click();
  await screenshot('create-kinesis');
  await finishCreating(tools, streams.fromKinesis);
  await expectText('Amazon Kinesis Data Streams');
  await screenshot('from-kinesis');
  const record = '{"page":"/basket"}';
  await createKinesisClient().send(
    new PutRecordCommand({
      StreamName: dataStream,
      PartitionKey: 'visitor-1',
      Data: Buffer.from(record),
    }),
  );
  await expectDelivery('visits/', record);
  log('stream from Kinesis created and its record delivered');
}

async function deleteStream({ page, log, openPage, screenshot, confirmDeletion, expectText }) {
  const name = streams.toBucket;
  await openPage(LIST);
  await page.getByRole('radio', { name: `Select ${name}` }).click();
  await screenshot('list-streams');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion({ word: name });
  await expectText(`Firehose stream ${name} is being deleted.`);
  await page.getByRole('radio', { name: `Select ${name}` }).waitFor({ state: 'hidden' });
  log('stream deleted');
}

async function walk(tools) {
  const endpointUrl = await setUp();
  await createStreamToBucket(tools);
  await sendDemoData(tools);
  await changeSettings(tools);
  await checkMonitoring(tools);
  await createStreamToEndpoint(tools, endpointUrl);
  await createStreamFromKinesis(tools);
  await deleteStream(tools);
}

async function cleanUp() {
  for (const name of Object.values(streams)) await rememberRole(name);
  const { function: lambdaFunction } = await readJson('GET', `/lambda/functions/${functionName}`);
  const steps = [
    ...Object.values(streams).map((name) => () => api('DELETE', `/firehose/streams/${name}`)),
    () => api('DELETE', `/kinesis/streams/${dataStream}`),
    () => api('DELETE', `/lambda/functions/${functionName}`),
    () => api('DELETE', functionLogGroup),
    () => {
      const roleName = lambdaFunction?.role?.split('/').at(-1);
      return roleName ? api('DELETE', `/iam/roles/${roleName}`) : undefined;
    },
    ...[...createdRoles].map((name) => () => api('DELETE', `/firehose/service-roles/${name}`)),
    () => api('POST', `/s3/buckets/${bucket}/empty`),
    () => api('DELETE', `/s3/buckets/${bucket}`),
  ];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      console.error(`Clean-up: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
    }
  }
}

await runSmoke({ name: 'firehose', warmUpPaths: [LIST, CREATE], walk, cleanUp });
