import { DescribeSchemaCommand, SchemasClient } from '@aws-sdk/client-schemas';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { ShareableTestEvent } from './shareable-test-events-service.js';

const HTTP_NOT_FOUND = 404;

describeLive('Lambda shareable test events against the live emulator', () => {
  const live = createLambdaLiveContext();
  const schemas = live.client('schemas', (config) => new SchemasClient(config));

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  it(
    'should keep the events in the schema the console reads and delete it with the last one',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const eventsPath = `/lambda/functions/${functionName}/shareable-test-events`;

      // Act
      await live.expectOk(`${eventsPath}/order`, 'PUT', { event: '{"id": 7}' });
      await live.expectOk(`${eventsPath}/refund`, 'PUT', { event: '{"id": 8}' });
      const { events } = await live.expectOk<{ events: ShareableTestEvent[] }>(eventsPath);
      const schema = await schemas.send(
        new DescribeSchemaCommand({
          RegistryName: 'lambda-testevent-schemas',
          SchemaName: `_${functionName}-schema`,
        }),
      );
      await live.expectOk(`${eventsPath}/order`, 'DELETE');
      await live.expectOk(`${eventsPath}/refund`, 'DELETE');
      const missing = await live.send(`${eventsPath}/refund`, 'DELETE');
      const afterDelete = await live.expectOk<{ events: ShareableTestEvent[] }>(eventsPath);

      // Assert
      expect(events.map((event) => event.name)).toEqual(['order', 'refund']);
      expect(JSON.parse(events[0]?.event ?? '')).toEqual({ id: 7 });
      expect(JSON.parse(schema.Content ?? '').components.examples.refund).toEqual({
        value: { id: 8 },
      });
      expect(missing.status).toBe(HTTP_NOT_FOUND);
      expect(afterDelete.events).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
