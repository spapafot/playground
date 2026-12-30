import {
  CloudFrontClient,
  CreateKeyValueStoreCommand,
  DeleteKeyValueStoreCommand,
  DescribeFunctionCommand,
  DescribeKeyValueStoreCommand,
  GetFunctionCommand,
  UpdateFunctionCommand,
} from '@aws-sdk/client-cloudfront';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  ask,
  expectOk,
  LIVE_PREFIX,
  LIVE_TIMEOUT_MS,
  liveClients,
  LiveSite,
  send,
  waitFor,
  waitForAnswer,
  waitUntilDeployed,
} from '../live-site.js';
import type { FunctionDetail } from './functions-service.js';

const getCloudFront = liveClients.provider('cloudfront', (base) => new CloudFrontClient(base));
const site = new LiveSite({ 'shop/index.html': 'shop' });
const functionNames: string[] = [];
const storeNames: string[] = [];

const INDEX_CODE = `function handler(event) {
  var request = event.request;
  console.log('asked for ' + request.uri);
  if (request.uri.endsWith('/')) request.uri += 'index.html';
  return request;
}
`;
const REDIRECT_CODE = `function handler(event) {
  return {
    statusCode: 302,
    statusDescription: 'Found',
    headers: { location: { value: '/closed' } },
  };
}
`;

const pathOf = (name: string, part = '') => `/functions/${name}${part}`;

async function createFunction(tags: Record<string, string> = {}): Promise<string> {
  const name = uniqueName(LIVE_PREFIX);
  await expectOk('POST', '/functions', {
    name,
    description: 'Finds the page of a folder',
    runtime: 'cloudfront-js-2.0',
    tags,
  });
  functionNames.push(name);
  return name;
}

async function getFunction(name: string): Promise<FunctionDetail> {
  return (await expectOk('GET', pathOf(name))).function;
}

async function saveAndPublish(name: string, code: string): Promise<void> {
  const { development } = await getFunction(name);
  await expectOk('PUT', pathOf(name, '/code'), { code, loaded: development.code });
  const saved = await getFunction(name);
  await expectOk('POST', pathOf(name, '/publish'), { eTag: saved.development.eTag });
}

/** The store that the pages can't change, made by another client. */
async function associateStore(name: string): Promise<string> {
  const cloudFront = getCloudFront();
  const storeName = uniqueName(LIVE_PREFIX);
  const { KeyValueStore } = await cloudFront.send(
    new CreateKeyValueStoreCommand({ Name: storeName }),
  );
  storeNames.push(storeName);
  const { development, description } = await getFunction(name);
  await cloudFront.send(
    new UpdateFunctionCommand({
      Name: name,
      IfMatch: development.eTag,
      FunctionCode: new TextEncoder().encode(development.code),
      FunctionConfig: {
        Comment: description,
        Runtime: 'cloudfront-js-2.0',
        KeyValueStoreAssociations: {
          Quantity: 1,
          Items: [{ KeyValueStoreARN: KeyValueStore?.ARN }],
        },
      },
    }),
  );
  return storeName;
}

beforeAll(() => site.setUp(), LIVE_TIMEOUT_MS);
afterAll(async () => {
  await site.tearDown();
  for (const name of functionNames) await send('DELETE', pathOf(name));
  const cloudFront = getCloudFront();
  for (const Name of storeNames) {
    const { ETag } = await cloudFront.send(new DescribeKeyValueStoreCommand({ Name }));
    await cloudFront.send(new DeleteKeyValueStoreCommand({ Name, IfMatch: ETag }));
  }
}, LIVE_TIMEOUT_MS);

describeLive('CloudFront functions (live)', () => {
  it(
    'should change the requests of a distribution once the function is published',
    async () => {
      // Arrange
      const name = await createFunction();
      const id = await site.createDistribution();
      const { domainName } = await waitUntilDeployed(id);
      await waitForAnswer(domainName, '/shop/index.html', 200);
      const place = { distributionId: id, pathPattern: null, event: 'viewerRequestFunction' };
      expect((await send('POST', pathOf(name, '/associations'), place)).status).toBe(400);

      // Act
      await saveAndPublish(name, INDEX_CODE);
      await expectOk('POST', pathOf(name, '/associations'), place);
      await waitUntilDeployed(id);

      // Assert
      const answer = await waitForAnswer(domainName, '/shop/', 200);
      expect(answer.body).toBe('shop');
      const used = await getFunction(name);
      expect(used).toMatchObject({
        status: 'DEPLOYED',
        live: { code: INDEX_CODE },
        associations: [{ ...place, description: LIVE_PREFIX }],
      });
      expect(await send('DELETE', pathOf(name))).toMatchObject({
        status: 409,
        body: { error: { code: 'FunctionInUse' } },
      });
      expect((await send('POST', pathOf(name, '/associations'), place)).status).toBe(409);

      // Act and assert: saved code runs only after the next publish
      const { development } = used;
      await expectOk('PUT', pathOf(name, '/code'), {
        code: REDIRECT_CODE,
        loaded: development.code,
      });
      expect((await ask(domainName, '/shop/')).body).toBe('shop');
      const stale = await send('POST', pathOf(name, '/publish'), { eTag: development.eTag });
      expect(stale).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      await saveAndPublish(name, REDIRECT_CODE);
      const redirect = await waitForAnswer(domainName, '/shop/', 302);
      expect(redirect.headers.location).toBe('/closed');

      // Act and assert: without the association, the function can be deleted
      await expectOk(
        'DELETE',
        pathOf(name, `/associations?distributionId=${id}&event=viewerRequestFunction`),
      );
      await waitForAnswer(domainName, '/shop/index.html', 200);
      await waitFor('the function to be free', async () =>
        (await send('DELETE', pathOf(name))).status === 204 ? true : undefined,
      );
      expect((await send('GET', pathOf(name))).status).toBe(404);
    },
    LIVE_TIMEOUT_MS,
  );

  it('should test the saved code and answer its output, logs and errors', async () => {
    // Arrange
    const name = await createFunction();
    const event = JSON.stringify({
      version: '1.0',
      context: { eventType: 'viewer-request' },
      viewer: { ip: '192.0.2.10' },
      request: { method: 'GET', uri: '/a/', querystring: {}, headers: {}, cookies: {} },
    });
    const runTest = async () =>
      (await expectOk('POST', pathOf(name, '/test'), { stage: 'DEVELOPMENT', event })).testResult;
    const { development } = await getFunction(name);

    // Act and assert
    expect(JSON.parse((await runTest()).output).request.uri).toBe('/a/');
    await expectOk('PUT', pathOf(name, '/code'), { code: INDEX_CODE, loaded: development.code });
    const result = await runTest();
    expect(JSON.parse(result.output).request.uri).toBe('/a/index.html');
    expect(result).toMatchObject({ errorMessage: null, logs: ['asked for /a/'] });
    await expectOk('PUT', pathOf(name, '/code'), { code: 'function handler( {' });
    expect(await runTest()).toMatchObject({
      output: '',
      errorMessage: expect.stringContaining('SyntaxError'),
    });
    const live = await send('POST', pathOf(name, '/test'), { stage: 'LIVE', event });
    expect(live.status).toBe(404);
  });

  it('should keep the key value store, the code and the tags through every save', async () => {
    // Arrange
    const name = await createFunction({ team: 'web' });
    const storeName = await associateStore(name);
    const { development, description } = await getFunction(name);
    const loaded = { description, runtime: development.runtime };

    // Act
    await expectOk('PUT', pathOf(name, '/details'), { ...loaded, description: '', loaded });
    await expectOk('PUT', pathOf(name, '/code'), { code: INDEX_CODE, loaded: development.code });
    await expectOk('PUT', pathOf(name, '/tags'), {
      tags: { team: 'web', stage: 'test' },
      loaded: { team: 'web' },
    });

    // Assert
    expect(await getFunction(name)).toMatchObject({
      description: '',
      status: 'UNPUBLISHED',
      development: {
        code: INDEX_CODE,
        runtime: 'cloudfront-js-2.0',
        keyValueStores: [{ name: storeName }],
      },
      live: null,
      tags: { team: 'web', stage: 'test' },
      associations: [],
    });
    const { eTag } = (await getFunction(name)).development;
    await expectOk('POST', pathOf(name, '/publish'), { eTag });
    expect((await getFunction(name)).live?.keyValueStores).toMatchObject([{ name: storeName }]);
    const { functions } = await expectOk('GET', '/functions');
    expect(functions.filter((row: { name: string }) => row.name === name)).toHaveLength(1);
    const again = await send('POST', '/functions', { ...loaded, name, tags: {} });
    expect(again.status).toBe(409);
    expect(again.body.error.message).toContain('already exists');
  });

  it('should keep code that is no UTF-8 when only the details change', async () => {
    // Arrange
    const name = await createFunction();
    const client = getCloudFront();
    const code = Uint8Array.from([...new TextEncoder().encode(INDEX_CODE), 0x2f, 0x2f, 0xfc]);
    const { ETag } = await client.send(
      new DescribeFunctionCommand({ Name: name, Stage: 'DEVELOPMENT' }),
    );
    await client.send(
      new UpdateFunctionCommand({
        Name: name,
        IfMatch: ETag,
        FunctionConfig: { Comment: '', Runtime: 'cloudfront-js-2.0' },
        FunctionCode: code,
      }),
    );
    const { development } = await getFunction(name);
    expect(development).toMatchObject({ code: `${INDEX_CODE}//\uFFFD`, isUtf8: false });

    // Act
    const loaded = { description: '', runtime: 'cloudfront-js-2.0' };
    await expectOk('PUT', pathOf(name, '/details'), { ...loaded, description: 'New', loaded });

    // Assert
    const stored = await client.send(new GetFunctionCommand({ Name: name, Stage: 'DEVELOPMENT' }));
    expect([...(stored.FunctionCode ?? [])]).toEqual([...code]);
    expect(stored.ETag).toBe((await getFunction(name)).development.eTag);
    expect((await getFunction(name)).description).toBe('New');
  });
});
