import {
  CloudFrontClient,
  CreateFunctionCommand,
  DeleteFunctionCommand,
  DescribeFunctionCommand,
  type FunctionConfig,
  GetFunctionCommand,
  ListDistributionsCommand,
  ListFunctionsCommand,
  ListKeyValueStoresCommand,
  ListTagsForResourceCommand,
  PublishFunctionCommand,
  TagResourceCommand,
  TestFunctionCommand,
  UpdateFunctionCommand,
} from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cloudFrontError,
  createTestRoutes,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
} from '../test-distribution.js';

const cloudFront = mockClient(CloudFrontClient);
const send = createTestRoutes();
const NAME = 'rewrite';
const ARN = `arn:aws:cloudfront::000000000000:function/${NAME}`;
const STORE_ARN = 'arn:aws:cloudfront::000000000000:key-value-store/1';
const CHANGED_AT = new Date('2027-01-05T10:00:00Z');
const CODE = 'function handler(event) {\n  return event.request;\n}\n';
const CONFIG: FunctionConfig = {
  Comment: 'Adds index.html',
  Runtime: 'cloudfront-js-2.0',
  KeyValueStoreAssociations: { Quantity: 1, Items: [{ KeyValueStoreARN: STORE_ARN }] },
};

const encode = (text: string) => new TextEncoder().encode(text) as never;
const decode = (bytes: unknown) => new TextDecoder().decode(bytes as Uint8Array);
const place = {
  distributionId: DISTRIBUTION_ID,
  pathPattern: '/images/*',
  event: 'viewerRequestFunction',
};

function summaryOf(config: FunctionConfig, stage: 'DEVELOPMENT' | 'LIVE' = 'DEVELOPMENT') {
  return {
    Name: NAME,
    Status: 'DEPLOYED',
    FunctionConfig: config,
    FunctionMetadata: { FunctionARN: ARN, Stage: stage, LastModifiedTime: CHANGED_AT },
  };
}

function mockStage(
  stage: 'DEVELOPMENT' | 'LIVE',
  config = CONFIG,
  code: string | Uint8Array = CODE,
  eTag = 'tag',
): void {
  cloudFront
    .on(DescribeFunctionCommand, { Name: NAME, Stage: stage })
    .resolves({ FunctionSummary: summaryOf(config, stage), ETag: eTag });
  cloudFront.on(GetFunctionCommand, { Name: NAME, Stage: stage }).resolves({
    FunctionCode: typeof code === 'string' ? encode(code) : (code as never),
    ETag: eTag,
  });
}

function mockMissingStage(stage: 'DEVELOPMENT' | 'LIVE'): void {
  const missing = cloudFrontError('NoSuchFunctionExists', 404, 'It does not exist.');
  cloudFront.on(DescribeFunctionCommand, { Name: NAME, Stage: stage }).rejects(missing);
  cloudFront.on(GetFunctionCommand, { Name: NAME, Stage: stage }).rejects(missing);
}

/** The code and the configuration of each update, in order. */
function updates() {
  return cloudFront.commandCalls(UpdateFunctionCommand).map((call) => {
    const { FunctionCode, FunctionConfig, IfMatch } = call.args[0].input;
    return { code: decode(FunctionCode), config: FunctionConfig, eTag: IfMatch };
  });
}

beforeEach(() => {
  cloudFront.reset();
  mockStage('DEVELOPMENT');
  mockMissingStage('LIVE');
  mockDistribution(cloudFront, fullConfig());
  cloudFront.on(ListDistributionsCommand).resolves({ DistributionList: { Items: [] } as never });
  cloudFront.on(UpdateFunctionCommand).resolves({});
});

describe('list of functions', () => {
  it('should read every page, once for each function', async () => {
    // Arrange
    cloudFront
      .on(ListFunctionsCommand, { Stage: 'DEVELOPMENT', Marker: undefined })
      .resolves({ FunctionList: { Items: [summaryOf(CONFIG)], NextMarker: 'b' } as never });
    cloudFront
      .on(ListFunctionsCommand, { Stage: 'DEVELOPMENT', Marker: 'b' })
      .resolves({ FunctionList: { Items: [{ Name: 'other', Status: 'UNPUBLISHED' }] } as never });

    // Act
    const { body } = await send('GET', '/functions');

    // Assert
    expect(body.functions).toEqual([
      {
        name: NAME,
        arn: ARN,
        description: 'Adds index.html',
        runtime: 'cloudfront-js-2.0',
        status: 'DEPLOYED',
        lastModifiedAt: CHANGED_AT.toISOString(),
      },
      {
        name: 'other',
        arn: '',
        description: '',
        runtime: '',
        status: 'UNPUBLISHED',
        lastModifiedAt: null,
      },
    ]);
  });
});

describe('detail of a function', () => {
  it('should answer both stages, the store, the tags and what runs the function', async () => {
    // Arrange
    const oldStore = `${STORE_ARN}-old`;
    mockStage(
      'LIVE',
      {
        Comment: '',
        Runtime: 'cloudfront-js-1.0',
        KeyValueStoreAssociations: { Quantity: 1, Items: [{ KeyValueStoreARN: oldStore }] },
      },
      'live code',
    );
    cloudFront.on(ListTagsForResourceCommand, { Resource: ARN }).resolves({
      Tags: { Items: [{ Key: 'team', Value: 'web' }] },
    });
    cloudFront.on(ListKeyValueStoresCommand).resolves({
      KeyValueStoreList: { Items: [{ ARN: STORE_ARN, Name: 'paths' }] } as never,
    });
    const functions = {
      Quantity: 1,
      Items: [{ EventType: 'viewer-response', FunctionARN: ARN }],
    };
    cloudFront.on(ListDistributionsCommand).resolves({
      DistributionList: {
        Items: [
          {
            Id: DISTRIBUTION_ID,
            Comment: 'Shop',
            DefaultCacheBehavior: { FunctionAssociations: functions },
            CacheBehaviors: { Items: [{ PathPattern: '/a/*', FunctionAssociations: functions }] },
          },
          { Id: 'E2', DefaultCacheBehavior: {} },
        ],
      } as never,
    });

    // Act
    const { body } = await send('GET', `/functions/${NAME}`);

    // Assert
    const lastModifiedAt = CHANGED_AT.toISOString();
    const usage = {
      distributionId: DISTRIBUTION_ID,
      description: 'Shop',
      event: 'viewerResponseFunction',
    };
    expect(body.function).toEqual({
      name: NAME,
      arn: ARN,
      description: 'Adds index.html',
      status: 'DEPLOYED',
      development: {
        runtime: 'cloudfront-js-2.0',
        code: CODE,
        isUtf8: true,
        lastModifiedAt,
        keyValueStores: [{ arn: STORE_ARN, name: 'paths' }],
        eTag: 'tag',
      },
      live: {
        runtime: 'cloudfront-js-1.0',
        code: 'live code',
        isUtf8: true,
        lastModifiedAt,
        keyValueStores: [{ arn: oldStore, name: null }],
      },
      tags: { team: 'web' },
      associations: [
        { ...usage, pathPattern: '/a/*' },
        { ...usage, pathPattern: null },
      ],
    });
  });

  it('should answer without a live stage and without the name of a store', async () => {
    cloudFront
      .on(ListKeyValueStoresCommand)
      .rejects(cloudFrontError('NotImplemented', 501, 'Not here.'));

    const { body } = await send('GET', `/functions/${NAME}`);

    expect(body.function).toMatchObject({
      live: null,
      development: { keyValueStores: [{ arn: STORE_ARN, name: null }] },
    });
  });

  it('should answer the ETag of the read that brings the code', async () => {
    cloudFront
      .on(DescribeFunctionCommand, { Name: NAME, Stage: 'DEVELOPMENT' })
      .resolves({ FunctionSummary: summaryOf(CONFIG), ETag: 'newer' });

    const { body } = await send('GET', `/functions/${NAME}`);

    expect(body.function.development).toMatchObject({ code: CODE, eTag: 'tag' });
  });

  it('should say that the code has bytes that are no UTF-8', async () => {
    mockStage('DEVELOPMENT', CONFIG, Uint8Array.of(0x2f, 0x2f, 0xfc));

    const { body } = await send('GET', `/functions/${NAME}`);

    expect(body.function.development).toMatchObject({ code: '//\uFFFD', isUtf8: false });
  });

  it('should answer 404 for a missing function', async () => {
    mockMissingStage('DEVELOPMENT');

    expect((await send('GET', `/functions/${NAME}`)).status).toBe(404);
  });
});

describe('new function', () => {
  const input = {
    name: NAME,
    description: '',
    runtime: 'cloudfront-js-2.0',
    tags: { team: 'web' },
  };

  it('should start with code that passes the request on', async () => {
    cloudFront.on(CreateFunctionCommand).resolves({});

    const { status, body } = await send('POST', '/functions', input);

    expect({ status, body }).toEqual({ status: 201, body: { function: { name: NAME } } });
    const [call] = cloudFront.commandCalls(CreateFunctionCommand);
    expect(call?.args[0].input).toMatchObject({
      Name: NAME,
      FunctionConfig: { Comment: '', Runtime: 'cloudfront-js-2.0' },
      Tags: { Items: [{ Key: 'team', Value: 'web' }] },
    });
    expect(decode(call?.args[0].input.FunctionCode)).toContain('return request;');
  });

  it('should say that the name is taken, which the emulator does not', async () => {
    cloudFront
      .on(CreateFunctionCommand)
      .rejects(cloudFrontError('FunctionAlreadyExists', 409, 'UnknownError'));

    const { status, body } = await send('POST', '/functions', input);

    expect(status).toBe(409);
    expect(body.error.message).toBe(`A function with the name ${NAME} already exists.`);
  });

  it('should refuse a name with blanks', async () => {
    expect((await send('POST', '/functions', { ...input, name: 'my function' })).status).toBe(400);
  });
});

describe('changes of a function', () => {
  it('should save the code with its blanks, and keep the settings and the store', async () => {
    const code = CODE.replace('  return', '    return');

    const { status } = await send('PUT', `/functions/${NAME}/code`, { code, loaded: CODE });

    expect(status).toBe(204);
    expect(updates()).toEqual([{ code, config: CONFIG, eTag: 'tag' }]);
  });

  it('should refuse to write over code that was changed elsewhere', async () => {
    const { status, body } = await send('PUT', `/functions/${NAME}/code`, {
      code: 'mine',
      loaded: 'older',
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(updates()).toEqual([]);
  });

  it('should save the details, and keep the code and the store', async () => {
    const loaded = { description: 'Adds index.html', runtime: 'cloudfront-js-2.0' };

    const { status } = await send('PUT', `/functions/${NAME}/details`, {
      ...loaded,
      description: 'New',
      loaded,
    });

    expect(status).toBe(204);
    expect(updates()).toEqual([{ code: CODE, config: { ...CONFIG, Comment: 'New' }, eTag: 'tag' }]);
  });

  it.each([
    ['Latin-1', Uint8Array.of(0x2f, 0x2f, 0x67, 0x72, 0xfc, 0x6e)],
    ['a byte order mark', Uint8Array.of(0xef, 0xbb, 0xbf, 0x2f, 0x2f, 0x0d, 0x0a)],
  ])('should send code with %s back byte by byte with new details', async (_case, code) => {
    mockStage('DEVELOPMENT', CONFIG, code);
    const loaded = { description: 'Adds index.html', runtime: 'cloudfront-js-2.0' };

    const { status } = await send('PUT', `/functions/${NAME}/details`, {
      ...loaded,
      description: 'New',
      loaded,
    });

    expect(status).toBe(204);
    const [call] = cloudFront.commandCalls(UpdateFunctionCommand);
    expect([...(call?.args[0].input.FunctionCode ?? [])]).toEqual([...code]);
  });

  it('should keep a byte order mark in front of changed code', async () => {
    mockStage('DEVELOPMENT', CONFIG, `\uFEFF${CODE}`);
    const { body } = await send('GET', `/functions/${NAME}`);
    const { code: loaded } = body.function.development;

    await send('PUT', `/functions/${NAME}/code`, { code: `${loaded}// new`, loaded });

    const [call] = cloudFront.commandCalls(UpdateFunctionCommand);
    expect([...(call?.args[0].input.FunctionCode ?? [])]).toEqual([
      ...new TextEncoder().encode(`\uFEFF${CODE}// new`),
    ]);
  });

  it('should start again when somebody else saved in the moment between', async () => {
    cloudFront
      .on(UpdateFunctionCommand)
      .rejectsOnce(cloudFrontError('InvalidIfMatchVersion', 400, 'Stale.'))
      .resolves({});

    const { status } = await send('PUT', `/functions/${NAME}/code`, { code: 'new', loaded: CODE });

    expect(status).toBe(204);
    expect(updates()).toHaveLength(2);
  });

  it('should refuse code of more than 10 KB', async () => {
    const { status } = await send('PUT', `/functions/${NAME}/code`, { code: 'x'.repeat(10_241) });

    expect(status).toBe(400);
  });

  it('should save the tags', async () => {
    cloudFront.on(ListTagsForResourceCommand).resolves({ Tags: { Items: [] } });
    cloudFront.on(TagResourceCommand).resolves({});

    const { status } = await send('PUT', `/functions/${NAME}/tags`, {
      tags: { team: 'web' },
      loaded: {},
    });

    expect(status).toBe(204);
    expect(cloudFront.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      Resource: ARN,
      Tags: { Items: [{ Key: 'team', Value: 'web' }] },
    });
  });
});

describe('test and publish', () => {
  const event = '{"version":"1.0"}';

  it('should answer the output, the logs and the utilization', async () => {
    cloudFront.on(TestFunctionCommand).resolves({
      TestResult: {
        FunctionOutput: '{"request":{}}',
        FunctionErrorMessage: '',
        FunctionExecutionLogs: ['seen'],
        ComputeUtilization: '16',
      },
    });

    const { body } = await send('POST', `/functions/${NAME}/test`, { stage: 'DEVELOPMENT', event });

    expect(body.testResult).toEqual({
      output: '{"request":{}}',
      errorMessage: null,
      logs: ['seen'],
      computeUtilization: 16,
    });
    expect(decode(cloudFront.commandCalls(TestFunctionCommand)[0]?.args[0].input.EventObject)).toBe(
      event,
    );
  });

  it('should answer the error of the function', async () => {
    cloudFront.on(TestFunctionCommand).resolves({
      TestResult: { FunctionOutput: '{}', FunctionErrorMessage: 'broken' },
    });

    const { body } = await send('POST', `/functions/${NAME}/test`, { stage: 'DEVELOPMENT', event });

    expect(body.testResult).toEqual({
      output: '',
      errorMessage: 'broken',
      logs: [],
      computeUtilization: null,
    });
  });

  it('should refuse an event that is no JSON object', async () => {
    const { status } = await send('POST', `/functions/${NAME}/test`, {
      stage: 'DEVELOPMENT',
      event: '[1]',
    });

    expect(status).toBe(400);
  });

  it('should publish only the code that the user saw', async () => {
    cloudFront.on(PublishFunctionCommand, { Name: NAME, IfMatch: 'tag' }).resolves({});
    cloudFront
      .on(PublishFunctionCommand, { Name: NAME, IfMatch: 'old' })
      .rejects(cloudFrontError('InvalidIfMatchVersion', 400, 'Stale.'));

    expect((await send('POST', `/functions/${NAME}/publish`, { eTag: 'tag' })).status).toBe(204);
    const { status, body } = await send('POST', `/functions/${NAME}/publish`, { eTag: 'old' });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
  });

  it('should delete with the ETag of a fresh read, and say why a used one stays', async () => {
    cloudFront
      .on(DeleteFunctionCommand, { Name: NAME, IfMatch: 'tag' })
      .rejectsOnce(cloudFrontError('FunctionInUse', 409, 'It is in use by 1 distributions'))
      .resolves({});

    const refused = await send('DELETE', `/functions/${NAME}`);
    expect(refused).toMatchObject({ status: 409, body: { error: { code: 'FunctionInUse' } } });
    expect((await send('DELETE', `/functions/${NAME}`)).status).toBe(204);
  });
});

describe('associations of a function', () => {
  const associations = `/functions/${NAME}/associations`;

  it('should add the function to one event of a behavior', async () => {
    const { status } = await send('POST', associations, place);

    expect(status).toBe(201);
    const config = fullConfig();
    const [legacy, images] = config.CacheBehaviors!.Items!;
    expect(savedConfigs(cloudFront)).toEqual([
      {
        ...config,
        CacheBehaviors: {
          Quantity: 2,
          Items: [
            legacy,
            {
              ...images,
              FunctionAssociations: {
                Quantity: 1,
                Items: [{ EventType: 'viewer-request', FunctionARN: ARN }],
              },
              LambdaFunctionAssociations: { Quantity: 0 },
            },
          ],
        },
      },
    ]);
  });

  it('should not take the place of another function', async () => {
    const { status, body } = await send('POST', associations, { ...place, pathPattern: null });

    expect(status).toBe(409);
    expect(body.error.message).toBe(
      'The default behavior already runs a function for each viewer request.',
    );
    expect(savedConfigs(cloudFront)).toEqual([]);
  });

  it('should not join a Lambda@Edge function at the viewer events', async () => {
    const config = fullConfig();
    config.CacheBehaviors!.Items![1]!.LambdaFunctionAssociations = {
      Quantity: 1,
      Items: [
        { EventType: 'viewer-response', LambdaFunctionARN: 'arn:aws:lambda:a:0:function:b:1' },
      ],
    };
    mockDistribution(cloudFront, config);

    const { status, body } = await send('POST', associations, place);

    expect(status).toBe(409);
    expect(body.error.message).toContain('Lambda@Edge');
  });

  it('should remove the function, but not another one at its place', async () => {
    const config = fullConfig();
    config.DefaultCacheBehavior!.FunctionAssociations!.Items![0]!.FunctionARN = ARN;
    const query = `distributionId=${DISTRIBUTION_ID}&event=viewerRequestFunction`;
    expect((await send('DELETE', `${associations}?${query}`)).status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([]);
    mockDistribution(cloudFront, config);

    const { status } = await send('DELETE', `${associations}?${query}`);

    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.DefaultCacheBehavior).toEqual({
      ...config.DefaultCacheBehavior,
      FunctionAssociations: { Quantity: 0 },
    });
  });

  it('should answer 404 for a behavior that is gone', async () => {
    const { status } = await send('POST', associations, { ...place, pathPattern: '/gone/*' });

    expect(status).toBe(404);
  });
});
