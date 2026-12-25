import { IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { AsyncInvocation } from './async-invocation-service.js';
import type { FunctionDestination } from './destinations-service.js';

const live = createLambdaLiveContext();
// The inline policy of createRole, which the test narrows
const ROLE_POLICY_NAME = 'live-test';
const FAILING_CODE = "export const handler = async () => { throw new Error('boom'); };\n";

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

async function createQueue(): Promise<{ name: string; arn: string }> {
  const name = live.uniqueName();
  await live.expectOk('/sqs/queues', 'POST', { name });
  live.onCleanUp(() => live.send(`/sqs/queues/${name}`, 'DELETE'));
  const { options } = await live.expectOk<{ options: { arn: string; name: string }[] }>(
    '/lambda/resource-options/queues',
  );
  const arn = options.find((option) => option.name === name)?.arn ?? '';
  return { name, arn };
}

describeLive('Lambda asynchronous invocation against the emulator', () => {
  it(
    'should deliver the record of a failed event to the destination and the dead-letter queue',
    async () => {
      // Arrange
      const functionName = await live.createFunction({ code: FAILING_CODE });
      const path = `/lambda/functions/${functionName}`;
      const [destination, deadLetter] = [await createQueue(), await createQueue()];

      // Act
      await live.expectOk(`${path}/async-invocation`, 'PUT', {
        maximumRetryAttempts: 0,
        maximumEventAgeInSeconds: 60,
        deadLetterArn: deadLetter.arn,
      });
      await live.expectOk(`${path}/destinations`, 'PUT', {
        condition: 'OnFailure',
        destinationArn: destination.arn,
        addRequiredPermissions: true,
      });
      await live.expectOk(`${path}/invoke`, 'POST', {
        payload: '{"order":1}',
        invocationType: 'Event',
      });
      const receive = (queueName: string) =>
        live.waitFor(`a message in ${queueName}`, async () => {
          const body = await live.expectOk<{ messages: { body: string }[] }>(
            `/sqs/queues/${queueName}/receive`,
            'POST',
            { maxMessages: 1, waitTimeSeconds: 1 },
          );
          return body.messages[0]?.body;
        });
      const record = JSON.parse(await receive(destination.name)) as Record<string, unknown>;
      const deadLetterBody = await receive(deadLetter.name);

      // Assert
      expect(record).toMatchObject({
        requestPayload: { order: 1 },
        requestContext: { condition: 'RetriesExhausted' },
      });
      expect(JSON.parse(deadLetterBody)).toEqual({ order: 1 });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should put the dead-letter queue back when the retry settings are refused',
    async () => {
      // Arrange
      const roleArn = await live.createRole('lambda.amazonaws.com');
      const functionName = await live.createFunction({
        settings: { executionRole: { type: 'existing', roleArn } },
      });
      const path = `/lambda/functions/${functionName}`;
      const [destination, deadLetter] = [await createQueue(), await createQueue()];
      await live.expectOk(`${path}/async-invocation`, 'PUT', {
        maximumRetryAttempts: 1,
        deadLetterArn: deadLetter.arn,
      });
      await live.expectOk(`${path}/destinations`, 'PUT', {
        condition: 'OnFailure',
        destinationArn: destination.arn,
      });
      // Lambda checks the destination again with every save of the retry settings
      await live
        .client('role-policy', (config) => new IAMClient(config))
        .send(
          new PutRolePolicyCommand({
            RoleName: roleArn.slice(roleArn.lastIndexOf('/') + 1),
            PolicyName: ROLE_POLICY_NAME,
            PolicyDocument: JSON.stringify({
              Version: '2012-10-17',
              Statement: [{ Effect: 'Allow', Action: 'sqs:SendMessage', Resource: deadLetter.arn }],
            }),
          }),
        );

      // Act
      const refused = await live.send(`${path}/async-invocation`, 'PUT', {
        maximumRetryAttempts: 0,
        deadLetterArn: null,
      });

      // Assert
      expect(refused).toMatchObject({
        status: 400,
        body: { error: { message: expect.stringContaining(destination.arn) } },
      });
      const { asyncInvocation } = await live.expectOk<{ asyncInvocation: AsyncInvocation }>(
        `${path}/async-invocation`,
      );
      expect(asyncInvocation).toMatchObject({
        maximumRetryAttempts: 1,
        deadLetterArn: deadLetter.arn,
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should keep the settings when a destination is removed',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}`;
      const queue = await createQueue();
      await live.expectOk(`${path}/async-invocation`, 'PUT', {
        maximumRetryAttempts: 1,
        maximumEventAgeInSeconds: 120,
        deadLetterArn: null,
      });
      await live.expectOk(`${path}/destinations`, 'PUT', {
        condition: 'OnSuccess',
        destinationArn: queue.arn,
      });

      // Act
      const before = await live.expectOk<{ destinations: FunctionDestination[] }>(
        `${path}/destinations`,
      );
      await live.expectOk(`${path}/destinations`, 'DELETE', { condition: 'OnSuccess' });
      const after = await live.expectOk<{ asyncInvocation: AsyncInvocation }>(
        `${path}/async-invocation`,
      );

      // Assert
      expect(before.destinations).toMatchObject([
        { condition: 'OnSuccess', destinationArn: queue.arn },
      ]);
      expect(after.asyncInvocation).toEqual({
        maximumRetryAttempts: 1,
        maximumEventAgeInSeconds: 120,
        onSuccessArn: null,
        onFailureArn: null,
        deadLetterArn: null,
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
