import {
  CreateAliasCommand,
  CreateFunctionUrlConfigCommand,
  GetAliasCommand,
  GetFunctionUrlConfigCommand,
  GetFunctionConfigurationCommand,
  type GetFunctionConfigurationCommandOutput,
  LambdaClient,
  PublishLayerVersionCommand,
  PublishVersionCommand,
  UpdateAliasCommand,
  UpdateFunctionConfigurationCommand,
  type UpdateFunctionConfigurationCommandInput,
  waitUntilFunctionUpdatedV2,
} from '@aws-sdk/client-lambda';
import { strToU8, zipSync } from 'fflate';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { FunctionDetail } from './functions/function-mappers.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from './lambda-live-context.js';

/**
 * Every test makes the change of another program with the SDK, saves one other change through
 * the route, and compares everything that the SDK reads afterwards.
 */
const live = createLambdaLiveContext();
let client: LambdaClient | undefined;
const lambdaClient = () => (client ??= live.client('sdk', (config) => new LambdaClient(config)));
const MAX_WAIT_SECONDS = 60;
const HTTP_CONFLICT = 409;
const CHANGED_ERROR = { error: { code: 'ChangedSinceOpened' } };

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

async function changeWithSdk(
  functionName: string,
  settings: Omit<UpdateFunctionConfigurationCommandInput, 'FunctionName'>,
): Promise<void> {
  await lambdaClient().send(
    new UpdateFunctionConfigurationCommand({ FunctionName: functionName, ...settings }),
  );
  await waitUntilFunctionUpdatedV2(
    { client: lambdaClient(), maxWaitTime: MAX_WAIT_SECONDS },
    { FunctionName: functionName },
  );
}

/** Everything the SDK reads, without the fields that every save changes. */
function settingsOf<Output extends object>(output: Output): Partial<Output> {
  const volatileFields = ['$metadata', 'LastModified', 'LastModifiedTime', 'RevisionId'];
  return Object.fromEntries(
    Object.entries(output).filter(([field]) => !volatileFields.includes(field)),
  ) as Partial<Output>;
}

async function readWithSdk(
  functionName: string,
): Promise<Partial<GetFunctionConfigurationCommandOutput>> {
  return settingsOf(
    await lambdaClient().send(new GetFunctionConfigurationCommand({ FunctionName: functionName })),
  );
}

async function openFunction(functionName: string): Promise<FunctionDetail> {
  const { function: detail } = await live.expectOk<{ function: FunctionDetail }>(
    `/lambda/functions/${functionName}`,
  );
  return detail;
}

async function publishLayer(): Promise<string> {
  const layerName = live.uniqueName();
  const { LayerVersionArn: arn = '', Version: version } = await lambdaClient().send(
    new PublishLayerVersionCommand({
      LayerName: layerName,
      Content: { ZipFile: zipSync({ 'nodejs/index.js': strToU8('module.exports = 1;') }) },
    }),
  );
  live.onCleanUp(() => live.send(`/lambda/layers/${layerName}/versions/${version}`, 'DELETE'));
  return arn;
}

describeLive('Lambda saves of a function that changed elsewhere', () => {
  it(
    'should change only the saved settings of a function',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}/configuration`;
      const [firstLayer, secondLayer] = [await publishLayer(), await publishLayer()];
      await changeWithSdk(functionName, {
        Description: 'Set elsewhere',
        MemorySize: 512,
        Timeout: 42,
        EphemeralStorage: { Size: 1024 },
        TracingConfig: { Mode: 'Active' },
        Environment: { Variables: { KEPT: '1', CHANGED: 'old', REMOVED: '3' } },
        LoggingConfig: {
          LogFormat: 'JSON',
          ApplicationLogLevel: 'WARN',
          SystemLogLevel: 'DEBUG',
          LogGroup: `/${functionName}/custom`,
        },
        Layers: [firstLayer],
      });
      const before = await readWithSdk(functionName);

      // Act
      await live.expectOk(path, 'PATCH', { timeout: 43 });
      await live.expectOk(path, 'PATCH', {
        environmentChanges: { changed: { CHANGED: 'new', ADDED: '4' }, removedKeys: ['REMOVED'] },
      });
      await live.expectOk(path, 'PATCH', { logging: { applicationLogLevel: 'ERROR' } });
      await live.expectOk(path, 'PATCH', { addedLayer: secondLayer });

      // Assert
      expect(await readWithSdk(functionName)).toEqual({
        ...before,
        Timeout: 43,
        Environment: { Variables: { KEPT: '1', CHANGED: 'new', ADDED: '4' } },
        LoggingConfig: { ...before.LoggingConfig, ApplicationLogLevel: 'ERROR' },
        Layers: [before.Layers?.[0], expect.objectContaining({ Arn: secondLayer })],
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should refuse layers and VPC settings that changed since the page opened',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}/configuration`;
      const { subnets } = await live.expectOk<{ subnets: { subnetId: string; vpcId: string }[] }>(
        '/ec2/network/subnets',
      );
      const { securityGroups } = await live.expectOk<{
        securityGroups: { groupId: string; vpcId: string }[];
      }>('/ec2/network/security-groups');
      const [subnet, otherSubnet] = subnets;
      const group = securityGroups.find((item) => item.vpcId === subnet?.vpcId);
      const opened = await openFunction(functionName);
      await changeWithSdk(functionName, {
        Layers: [await publishLayer()],
        VpcConfig: {
          SubnetIds: [subnet?.subnetId ?? ''],
          SecurityGroupIds: [group?.groupId ?? ''],
          Ipv6AllowedForDualStack: true,
        },
      });
      const before = await readWithSdk(functionName);

      // Act
      const layers = await live.send(path, 'PATCH', {
        layers: [],
        loaded: { layers: opened.layers },
      });
      const vpc = await live.send(path, 'PATCH', { vpc: null, loaded: { vpc: opened.vpc } });
      const afterRefusals = await readWithSdk(functionName);
      const { vpc: loadedVpc } = await openFunction(functionName);
      await live.expectOk(path, 'PATCH', {
        vpc: { subnetIds: [otherSubnet?.subnetId], securityGroupIds: [group?.groupId] },
        loaded: { vpc: loadedVpc },
      });

      // Assert
      expect(layers).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      expect(vpc).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      expect(afterRefusals).toEqual(before);
      expect(await readWithSdk(functionName)).toEqual({
        ...before,
        VpcConfig: { ...before.VpcConfig, SubnetIds: [otherSubnet?.subnetId] },
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should change only the saved settings of a function URL',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}/url`;
      await lambdaClient().send(
        new CreateFunctionUrlConfigCommand({
          FunctionName: functionName,
          AuthType: 'AWS_IAM',
          InvokeMode: 'RESPONSE_STREAM',
          Cors: {
            AllowOrigins: ['https://a.example'],
            AllowMethods: ['GET'],
            AllowHeaders: ['x-kept'],
            ExposeHeaders: ['x-exposed'],
            MaxAge: 300,
            AllowCredentials: true,
          },
        }),
      );
      const read = async () =>
        settingsOf(
          await lambdaClient().send(
            new GetFunctionUrlConfigCommand({ FunctionName: functionName }),
          ),
        );
      const before = await read();

      // Act
      await live.expectOk(path, 'PATCH', { cors: { allowOrigins: ['https://b.example'] } });
      const afterCors = await read();
      await live.expectOk(path, 'PATCH', { invokeMode: 'BUFFERED' });
      const secondCreate = await live.send(path, 'PUT', { authType: 'NONE' });
      // The page opened with no origins, so the one that is set now came from elsewhere
      const lists = { allowMethods: [], allowHeaders: [], exposeHeaders: [] };
      await live.expectOk(path, 'PATCH', {
        cors: { allowOrigins: ['https://c.example'] },
        loaded: { cors: { ...lists, allowOrigins: [] } },
      });
      const merged = await read();
      await live.expectOk(path, 'PATCH', {
        cors: { allowOrigins: ['https://b.example'] },
        loaded: { cors: { ...lists, allowOrigins: ['https://b.example', 'https://c.example'] } },
      });
      const refused = await live.send(path, 'PATCH', {
        cors: { maxAge: 60 },
        loaded: { cors: null },
      });

      // Assert
      expect(merged.Cors?.AllowOrigins).toEqual(['https://b.example', 'https://c.example']);
      expect(refused).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      const cors = { ...before.Cors, AllowOrigins: ['https://b.example'] };
      expect(afterCors).toEqual({ ...before, Cors: cors });
      expect(await read()).toEqual({ ...before, Cors: cors, InvokeMode: 'BUFFERED' });
      expect(secondCreate.status).toBe(HTTP_CONFLICT);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should refuse an alias weight and a log level that no longer fit',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      for (const description of ['one', 'two', 'three']) {
        await changeWithSdk(functionName, { Description: description });
        await lambdaClient().send(new PublishVersionCommand({ FunctionName: functionName }));
      }
      const alias = { FunctionName: functionName, Name: 'live' };
      await lambdaClient().send(
        new CreateAliasCommand({
          ...alias,
          FunctionVersion: '1',
          RoutingConfig: { AdditionalVersionWeights: { 2: 0.25 } },
        }),
      );
      const readWeights = async () =>
        (await lambdaClient().send(new GetAliasCommand(alias))).RoutingConfig
          ?.AdditionalVersionWeights;
      const saveWeight = (additionalVersionWeights: Record<string, number>) =>
        live.send(`/lambda/functions/${functionName}/aliases/live`, 'PATCH', {
          additionalVersion: { version: '2', weight: 55 },
          loaded: { additionalVersionWeights },
        });
      const configurationPath = `/lambda/functions/${functionName}/configuration`;

      // Act: the forms opened with 25% for version 2 and with JSON logs
      await lambdaClient().send(
        new UpdateAliasCommand({
          ...alias,
          RoutingConfig: { AdditionalVersionWeights: { 3: 0.1 } },
        }),
      );
      const refusedWeight = await saveWeight({ 2: 25 });
      const keptWeights = await readWeights();
      const savedWeight = await saveWeight({ 3: 10 });
      const refusedLevel = await live.send(configurationPath, 'PATCH', {
        logging: { applicationLogLevel: 'ERROR' },
        loaded: { logFormat: 'JSON' },
      });
      await live.expectOk(configurationPath, 'PATCH', {
        logging: { logFormat: 'JSON', applicationLogLevel: 'ERROR', systemLogLevel: 'WARN' },
        loaded: { logFormat: 'Text' },
      });

      // Assert
      expect(refusedWeight).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      expect(keptWeights).toEqual({ 3: 0.1 });
      expect(savedWeight.status).toBe(200);
      expect(await readWeights()).toEqual({ 2: 0.55 });
      expect(refusedLevel).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      expect((await readWithSdk(functionName)).LoggingConfig).toMatchObject({
        LogFormat: 'JSON',
        ApplicationLogLevel: 'ERROR',
        SystemLogLevel: 'WARN',
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should say in plain words that the function was deleted',
    async () => {
      // Arrange
      const functionName = live.uniqueName();

      // Act
      const answer = await live.send(`/lambda/functions/${functionName}/configuration`, 'PATCH', {
        timeout: 5,
      });

      // Assert
      expect(answer).toMatchObject({
        status: 404,
        body: {
          error: { message: expect.stringContaining(`function ${functionName} does not exist`) },
        },
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should refuse to deploy over code that was deployed since the editor opened',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}/code`;
      const { code: opened } = await live.expectOk<{ code: { codeSha256: string } }>(path);
      const files = [{ path: 'index.mjs', content: 'export const handler = async () => 1;\n' }];
      await live.expectOk(path, 'PUT', { files: [{ path: 'other.mjs', content: '// new\n' }] });
      const before = await readWithSdk(functionName);

      // Act
      const refused = await live.send(path, 'PUT', {
        files,
        loaded: { codeSha256: opened.codeSha256 },
      });
      const afterRefusal = await readWithSdk(functionName);
      const { code: loaded } = await live.expectOk<{ code: { codeSha256: string } }>(path);
      const saved = await live.send(path, 'PUT', {
        files,
        loaded: { codeSha256: loaded.codeSha256 },
      });

      // Assert
      expect(refused).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      expect(afterRefusal).toEqual(before);
      expect(saved.status).toBe(200);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
