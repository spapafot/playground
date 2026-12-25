import {
  AddPermissionCommand,
  CreateAliasCommand,
  CreateCodeSigningConfigCommand,
  CreateEventSourceMappingCommand,
  GetAliasCommand,
  GetCodeSigningConfigCommand,
  GetEventSourceMappingCommand,
  GetFunctionConfigurationCommand,
  GetFunctionEventInvokeConfigCommand,
  GetPolicyCommand,
  LambdaClient,
  ListTagsCommand,
  PublishVersionCommand,
  PutFunctionEventInvokeConfigCommand,
  RemovePermissionCommand,
  TagResourceCommand,
  UpdateEventSourceMappingCommand,
} from '@aws-sdk/client-lambda';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from './lambda-live-context.js';
import type { FunctionPolicy } from './permissions/permissions-service.js';

/**
 * The resources around a function: each test makes one with options that the forms don't have,
 * saves one change through the route, and compares everything that the SDK reads afterwards.
 */
const live = createLambdaLiveContext();
let client: LambdaClient | undefined;
const lambdaClient = () => (client ??= live.client('sdk', (config) => new LambdaClient(config)));
const HTTP_CONFLICT = 409;
const CHANGED_ERROR = { error: { code: 'ChangedSinceOpened' } };
const ORDER_FILTER = '{"body":{"type":["order"]}}';
const REFUND_FILTER = '{"body":{"type":["refund"]}}';
const RETURN_FILTER = '{"body":{"type":["return"]}}';

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

/** Everything the SDK reads, without the fields that every save changes. */
function settingsOf<Output extends object>(output: Output): Partial<Output> {
  const volatileFields = ['$metadata', 'LastModified', 'RevisionId', 'State'];
  return Object.fromEntries(
    Object.entries(output).filter(([field]) => !volatileFields.includes(field)),
  ) as Partial<Output>;
}

async function createQueueArn(): Promise<string> {
  const name = live.uniqueName();
  await live.expectOk('/sqs/queues', 'POST', { name });
  live.onCleanUp(() => live.send(`/sqs/queues/${name}`, 'DELETE'));
  return `arn:aws:sqs:us-east-1:000000000000:${name}`;
}

describeLive('Lambda saves of the resources around a function', () => {
  it(
    'should change only the description of an alias, and clear its second version',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const publish = () =>
        lambdaClient().send(new PublishVersionCommand({ FunctionName: functionName }));
      await publish();
      await live.expectOk(`/lambda/functions/${functionName}/configuration`, 'PATCH', {
        description: 'second version',
      });
      await publish();
      await lambdaClient().send(
        new CreateAliasCommand({
          FunctionName: functionName,
          Name: 'live',
          FunctionVersion: '1',
          Description: 'Before',
          RoutingConfig: { AdditionalVersionWeights: { 2: 0.25 } },
        }),
      );
      const read = async () =>
        settingsOf(
          await lambdaClient().send(
            new GetAliasCommand({ FunctionName: functionName, Name: 'live' }),
          ),
        );
      const before = await read();
      const path = `/lambda/functions/${functionName}/aliases/live`;

      // Act
      await live.expectOk(path, 'PATCH', { description: 'After' });
      const described = await read();
      await live.expectOk(path, 'PATCH', { additionalVersion: null });

      // Assert
      expect(before.RoutingConfig?.AdditionalVersionWeights).toEqual({ 2: 0.25 });
      expect(described).toEqual({ ...before, Description: 'After' });
      expect(await read()).toMatchObject({ FunctionVersion: '1', Description: 'After' });
      expect((await read()).RoutingConfig?.AdditionalVersionWeights ?? {}).toEqual({});
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should change only the retry attempts of asynchronous invocation',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const [destination, deadLetter] = [await createQueueArn(), await createQueueArn()];
      const path = `/lambda/functions/${functionName}/async-invocation`;
      await live.expectOk(path, 'PUT', { deadLetterArn: deadLetter });
      await lambdaClient().send(
        new PutFunctionEventInvokeConfigCommand({
          FunctionName: functionName,
          MaximumEventAgeInSeconds: 900,
          MaximumRetryAttempts: 0,
          DestinationConfig: { OnFailure: { Destination: destination } },
        }),
      );
      const read = async () =>
        settingsOf(
          await lambdaClient().send(
            new GetFunctionEventInvokeConfigCommand({ FunctionName: functionName }),
          ),
        );
      const before = await read();

      // Act
      await live.expectOk(path, 'PUT', { maximumRetryAttempts: 1 });

      // Assert
      const { DeadLetterConfig: deadLetterConfig } = await lambdaClient().send(
        new GetFunctionConfigurationCommand({ FunctionName: functionName }),
      );
      expect(await read()).toEqual({ ...before, MaximumRetryAttempts: 1 });
      expect(deadLetterConfig?.TargetArn).toBe(deadLetter);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should change only the saved settings of a trigger and keep a filter added elsewhere',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const { UUID: uuid = '' } = await lambdaClient().send(
        new CreateEventSourceMappingCommand({
          FunctionName: functionName,
          EventSourceArn: await createQueueArn(),
          BatchSize: 20,
          MaximumBatchingWindowInSeconds: 5,
          Enabled: false,
          ScalingConfig: { MaximumConcurrency: 7 },
          FunctionResponseTypes: ['ReportBatchItemFailures'],
          FilterCriteria: { Filters: [{ Pattern: ORDER_FILTER }, { Pattern: REFUND_FILTER }] },
        }),
      );
      const path = `/lambda/event-source-mappings/${uuid}`;
      live.onCleanUp(() => live.send(path, 'DELETE'));
      const settled = () =>
        live.waitFor('the trigger to settle', async () => {
          const mapping = await lambdaClient().send(
            new GetEventSourceMappingCommand({ UUID: uuid }),
          );
          return mapping.State === 'Disabled' && settingsOf(mapping);
        });
      await settled();
      const Filters = [ORDER_FILTER, REFUND_FILTER, RETURN_FILTER].map((Pattern) => ({ Pattern }));
      await lambdaClient().send(
        new UpdateEventSourceMappingCommand({ UUID: uuid, FilterCriteria: { Filters } }),
      );
      const before = await settled();

      // Act
      await live.expectOk(path, 'PATCH', { batchSize: 25 });
      await settled();
      await live.expectOk(path, 'PATCH', {
        filterPatterns: [ORDER_FILTER],
        loaded: { filterPatterns: [ORDER_FILTER, REFUND_FILTER] },
      });

      // Assert
      expect(await settled()).toEqual({
        ...before,
        BatchSize: 25,
        FilterCriteria: { Filters: [{ Pattern: ORDER_FILTER }, { Pattern: RETURN_FILTER }] },
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should refuse a permission statement that was replaced since the form opened',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const statement = {
        FunctionName: functionName,
        StatementId: 'topic',
        Action: 'lambda:InvokeFunction',
        Principal: 'sns.amazonaws.com',
      };
      await lambdaClient().send(new AddPermissionCommand(statement));
      const readPolicy = async () =>
        (await lambdaClient().send(new GetPolicyCommand({ FunctionName: functionName }))).Policy;
      const open = async () => {
        const { policy } = await live.expectOk<{ policy: FunctionPolicy }>(
          `/lambda/functions/${functionName}/policy`,
        );
        return policy.statements[0]?.editable;
      };
      const opened = await open();
      await lambdaClient().send(
        new RemovePermissionCommand({ FunctionName: functionName, StatementId: 'topic' }),
      );
      await lambdaClient().send(
        new AddPermissionCommand({ ...statement, SourceAccount: '000000000000' }),
      );
      const before = await readPolicy();
      const path = `/lambda/functions/${functionName}/policy/statements/topic`;
      const edited = { principal: 's3.amazonaws.com', action: 'lambda:InvokeFunction' };

      // Act
      const refused = await live.send(path, 'PUT', { ...edited, loaded: opened });
      const afterRefusal = await readPolicy();
      const saved = await live.send(path, 'PUT', { ...edited, loaded: await open() });

      // Assert
      expect(refused).toMatchObject({ status: HTTP_CONFLICT, body: CHANGED_ERROR });
      expect(afterRefusal).toBe(before);
      expect(saved.status).toBe(200);
      expect(await readPolicy()).toContain('s3.amazonaws.com');
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should change only the saved settings and tags of a code signing configuration',
    async () => {
      // Arrange
      const profile = (name: string) =>
        `arn:aws:signer:us-east-1:000000000000:/signing-profiles/${name}/abcdefghij`;
      const { CodeSigningConfig: created } = await lambdaClient().send(
        new CreateCodeSigningConfigCommand({
          Description: 'Before',
          AllowedPublishers: { SigningProfileVersionArns: [profile('first'), profile('second')] },
          CodeSigningPolicies: { UntrustedArtifactOnDeployment: 'Enforce' },
        }),
      );
      const arn = created?.CodeSigningConfigArn ?? '';
      const path = `/lambda/code-signing-configs/${encodeURIComponent(arn)}`;
      live.onCleanUp(() => live.send(path, 'DELETE'));
      await lambdaClient().send(
        new TagResourceCommand({ Resource: arn, Tags: { team: 'new', added: 'elsewhere' } }),
      );

      // Act
      await live.expectOk(path, 'PUT', { description: 'After' });
      await live.expectOk(path, 'PUT', {
        signingProfileVersionArns: [profile('first'), profile('third')],
        // The second one was added elsewhere after the form opened
        loaded: { signingProfileVersionArns: [profile('first')] },
      });
      await live.expectOk(`/lambda/resource-tags/${encodeURIComponent(arn)}`, 'PUT', {
        tags: { team: 'old', owner: 'me' },
        loaded: { team: 'old' },
      });

      // Assert
      const { CodeSigningConfig: saved = {} } = await lambdaClient().send(
        new GetCodeSigningConfigCommand({ CodeSigningConfigArn: arn }),
      );
      const { Tags: tags } = await lambdaClient().send(new ListTagsCommand({ Resource: arn }));
      expect(settingsOf(saved)).toEqual({
        ...settingsOf(created ?? {}),
        Description: 'After',
        AllowedPublishers: {
          SigningProfileVersionArns: [profile('first'), profile('second'), profile('third')],
        },
      });
      expect(tags).toEqual({ team: 'new', added: 'elsewhere', owner: 'me' });
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
