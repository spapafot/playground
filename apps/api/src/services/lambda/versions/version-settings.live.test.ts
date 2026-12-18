import { CloudWatchLogsClient, FilterLogEventsCommand } from '@aws-sdk/client-cloudwatch-logs';
import {
  DeleteRuleCommand,
  EventBridgeClient,
  PutEventsCommand,
} from '@aws-sdk/client-eventbridge';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { AsyncInvocation } from '../async-invocation/async-invocation-service.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { FunctionPolicy } from '../permissions/permissions-service.js';
import type { PushTrigger } from '../push-triggers/push-triggers-service.js';
import type { EventSourceMapping } from '../triggers/event-source-mappings-service.js';

const ECHO_CODE = `export const handler = async (event) => {
  console.log('EVENT ' + JSON.stringify(event));
  return { statusCode: 200, body: 'ok' };
};
`;
const VERSION_QUERY = '?qualifier=1';
// The log streams of a published version carry it in brackets: <date>/[1]<id>
const VERSION_STREAM_MARKER = '[1]';

describeLive('Lambda settings of a published version against the live emulator', () => {
  const live = createLambdaLiveContext();
  const logs = live.client('logs', (config) => new CloudWatchLogsClient(config));
  const events = live.client('events', (config) => new EventBridgeClient(config));

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  async function createQueueArn(): Promise<string> {
    const name = live.uniqueName();
    await live.expectOk('/sqs/queues', 'POST', { name, type: 'standard' });
    live.onCleanUp(() => live.send(`/sqs/queues/${name}`, 'DELETE'));
    const { options } = await live.expectOk<{ options: { arn: string; name: string }[] }>(
      '/lambda/resource-options/queues',
    );
    return options.find((option) => option.name === name)?.arn ?? '';
  }

  it(
    "should keep a version's permissions, settings and triggers apart from the function's",
    async () => {
      // Arrange
      const functionName = await live.createFunction({ code: ECHO_CODE });
      const path = `/lambda/functions/${functionName}`;
      await live.expectOk(`${path}/versions`, 'POST', {});
      const queueArn = await createQueueArn();
      const ruleName = live.uniqueName();
      live.onCleanUp(() => events.send(new DeleteRuleCommand({ Name: ruleName })));

      // Act
      await live.expectOk(`${path}/policy/statements${VERSION_QUERY}`, 'POST', {
        statementId: 'version-only',
        principal: '000000000000',
        action: 'lambda:InvokeFunction',
      });
      await live.expectOk(`${path}/async-invocation${VERSION_QUERY}`, 'PUT', {
        maximumRetryAttempts: 0,
        maximumEventAgeInSeconds: 120,
        deadLetterArn: null,
      });
      const { eventSourceMapping } = await live.expectOk<{
        eventSourceMapping: EventSourceMapping;
      }>(`${path}/event-source-mappings${VERSION_QUERY}`, 'POST', {
        eventSourceArn: queueArn,
        enabled: false,
        batchSize: 1,
      });
      live.onCleanUp(async () => {
        await live
          .waitFor('the mapping to settle', async () => {
            const { eventSourceMapping: current } = await live.expectOk<{
              eventSourceMapping: EventSourceMapping;
            }>(`/lambda/event-source-mappings/${eventSourceMapping.uuid}`);
            return current.state === 'Disabled' || undefined;
          })
          .catch(() => undefined);
        await live.send(`/lambda/event-source-mappings/${eventSourceMapping.uuid}`, 'DELETE');
      });
      await live.expectOk(`${path}/push-triggers${VERSION_QUERY}`, 'POST', {
        source: 'eventbridge',
        rule: { newRule: { name: ruleName, eventPattern: JSON.stringify({ source: [ruleName] }) } },
      });
      await events.send(
        new PutEventsCommand({
          Entries: [
            { Source: ruleName, DetailType: 'test', Detail: '{"marker":"version-marker"}' },
          ],
        }),
      );

      // Assert
      const policyOf = async (query: string) =>
        (await live.expectOk<{ policy: FunctionPolicy }>(`${path}/policy${query}`)).policy;
      expect((await policyOf(VERSION_QUERY)).statements.map(({ sid }) => sid)).toContain(
        'version-only',
      );
      expect((await policyOf('')).statements.map(({ sid }) => sid)).not.toContain('version-only');

      const settingsOf = async (query: string) =>
        (
          await live.expectOk<{ asyncInvocation: AsyncInvocation }>(
            `${path}/async-invocation${query}`,
          )
        ).asyncInvocation;
      expect(await settingsOf(VERSION_QUERY)).toMatchObject({ maximumRetryAttempts: 0 });
      expect(await settingsOf('')).toMatchObject({ maximumRetryAttempts: 2 });

      const mappingsOf = async (query: string) =>
        (
          await live.expectOk<{ eventSourceMappings: EventSourceMapping[] }>(
            `${path}/event-source-mappings${query}`,
          )
        ).eventSourceMappings.map(({ uuid }) => uuid);
      expect(await mappingsOf(VERSION_QUERY)).toEqual([eventSourceMapping.uuid]);
      expect(await mappingsOf('')).toEqual([]);

      const triggersOf = async (query: string) =>
        (await live.expectOk<{ pushTriggers: PushTrigger[] }>(`${path}/push-triggers${query}`))
          .pushTriggers;
      const [rule] = await triggersOf(VERSION_QUERY);
      expect(rule).toMatchObject({ source: 'eventbridge', ruleName });
      expect(await triggersOf('')).toEqual([]);
      await live.waitFor('the event in the log stream of version 1', async () => {
        const { events: logEvents = [] } = await logs
          .send(new FilterLogEventsCommand({ logGroupName: `/aws/lambda/${functionName}` }))
          .catch(() => ({ events: [] }));
        return (
          logEvents.some(
            ({ message = '', logStreamName = '' }) =>
              message.includes('version-marker') && logStreamName.includes(VERSION_STREAM_MARKER),
          ) || undefined
        );
      });

      await live.expectOk(
        `${path}/push-triggers/${encodeURIComponent(rule!.id)}${VERSION_QUERY}`,
        'DELETE',
      );
      expect(await triggersOf(VERSION_QUERY)).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
