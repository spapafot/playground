import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../test/live-lambda.js';

const RECEIVE_WAIT_SECONDS = 5;
const QUIET_WAIT_SECONDS = 2;

interface EventBusBody {
  eventBus: { name: string; arn: string; isDefault: boolean; tags: Record<string, string> };
}

interface RuleBody {
  rule: {
    state: string;
    eventPattern: string | null;
    targets: Array<{ id: string; arn: string; kind: string }>;
    tags: Record<string, string>;
  };
}

interface ReceivedBody {
  messages: Array<{ body: string; receiptHandle: string }>;
}

describeLive('EventBridge against the live emulator', () => {
  const app = liveApp();
  const { createLoggingFunction, deleteLoggingFunction, waitForLogMessage, functionStatementIds } =
    createLiveLambdaHelpers(app);
  const busName = uniqueName('lc-eb-bus');
  const queueName = uniqueName('lc-eb-queue');
  const ruleName = uniqueName('lc-eb-rule');
  const source = `${uniqueName('lc-eb')}.orders`;
  const rulePath = `/api/eventbridge/buses/${busName}/rules/${ruleName}`;
  const functionName = uniqueName('lc-eb-fn');
  const lambdaRuleName = uniqueName('lc-eb-rule');
  const lambdaRulePath = `/api/eventbridge/buses/${busName}/rules/${lambdaRuleName}`;
  let queueArn = '';

  function send(method: string, path: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  function putEvent(eventSource: string, detail: Record<string, unknown>) {
    return send('POST', '/api/eventbridge/events', {
      entries: [
        {
          eventBusName: busName,
          source: eventSource,
          detailType: 'OrderCreated',
          detail: JSON.stringify(detail),
        },
      ],
    });
  }

  async function receive(waitTimeSeconds: number): Promise<ReceivedBody['messages']> {
    const response = await send('POST', `/api/sqs/queues/${queueName}/receive`, {
      maxMessages: 10,
      waitTimeSeconds,
    });
    expect(response.status).toBe(200);
    const { messages } = (await response.json()) as ReceivedBody;
    for (const message of messages) {
      await send('DELETE', `/api/sqs/queues/${queueName}/messages`, {
        receiptHandle: message.receiptHandle,
      });
    }
    return messages;
  }

  beforeAll(async () => {
    const busResponse = await send('POST', '/api/eventbridge/buses', {
      name: busName,
      description: 'Playground live test bus',
      tags: { team: 'eventbridge' },
    });
    expect(busResponse.status).toBe(201);

    const queueResponse = await send('POST', '/api/sqs/queues', { name: queueName });
    expect(queueResponse.status).toBe(201);
    const queueDetail = (await (await send('GET', `/api/sqs/queues/${queueName}`)).json()) as {
      queue: { arn: string };
    };
    queueArn = queueDetail.queue.arn;

    const ruleResponse = await send('POST', `/api/eventbridge/buses/${busName}/rules`, {
      name: ruleName,
      description: 'Routes orders to the test queue',
      state: 'ENABLED',
      eventPattern: JSON.stringify({ source: [source] }),
      targets: [{ arn: queueArn }],
      tags: { purpose: 'live-test' },
    });
    expect(ruleResponse.status).toBe(201);
    expect(await ruleResponse.json()).toMatchObject({ targetError: null });
  });

  afterAll(async () => {
    // Each call may fail when a test already removed the resource
    await send('DELETE', rulePath);
    await send('DELETE', lambdaRulePath);
    await send('DELETE', `/api/eventbridge/buses/${busName}`);
    await send('DELETE', `/api/sqs/queues/${queueName}`);
    await deleteLoggingFunction(functionName);
  });

  it('should list the default bus and refuse to delete it', async () => {
    // Act
    const listResponse = await send('GET', '/api/eventbridge/buses');
    const deleteResponse = await send('DELETE', '/api/eventbridge/buses/default');

    // Assert
    const { eventBuses } = (await listResponse.json()) as {
      eventBuses: Array<{ name: string; isDefault: boolean }>;
    };
    expect(eventBuses).toContainEqual(
      expect.objectContaining({ name: 'default', isDefault: true }),
    );
    expect(eventBuses).toContainEqual(expect.objectContaining({ name: busName, isDefault: false }));
    expect(deleteResponse.status).toBe(400);
  });

  it('should describe the custom bus with its tags', async () => {
    // Act
    const response = await send('GET', `/api/eventbridge/buses/${busName}`);

    // Assert
    expect(response.status).toBe(200);
    const { eventBus } = (await response.json()) as EventBusBody;
    expect(eventBus).toMatchObject({
      name: busName,
      isDefault: false,
      tags: { team: 'eventbridge' },
    });
  });

  it('should refuse to delete a bus that still has rules', async () => {
    // Act
    const response = await send('DELETE', `/api/eventbridge/buses/${busName}`);

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'ValidationException' } });
  });

  it('should return the rule with its queue target and tags', async () => {
    // Act
    const response = await send('GET', rulePath);

    // Assert
    expect(response.status).toBe(200);
    const { rule } = (await response.json()) as RuleBody;
    expect(rule.state).toBe('ENABLED');
    expect(rule.targets).toEqual([
      expect.objectContaining({ id: 'Target1', arn: queueArn, kind: 'sqs' }),
    ]);
    expect(rule.tags).toEqual({ purpose: 'live-test' });
  });

  it('should deliver only matching events to the SQS queue target', async () => {
    // Arrange
    await putEvent('lc-eb.other', { order: 0 });

    // Act
    const putResponse = await putEvent(source, { order: 1 });
    const messages = await receive(RECEIVE_WAIT_SECONDS);

    // Assert
    expect(await putResponse.json()).toMatchObject({ failedEntryCount: 0 });
    expect(messages).toHaveLength(1);
    expect(JSON.parse(messages[0]?.body ?? '{}')).toMatchObject({
      source,
      'detail-type': 'OrderCreated',
      detail: { order: 1 },
    });
  });

  it(
    'should let the rule invoke a Lambda function target and deliver matching events to it',
    async () => {
      // Arrange
      const functionArn = await createLoggingFunction(functionName);
      const lambdaSource = `${uniqueName('lc-eb')}.lambda`;
      const marker = uniqueName('lc-eb-marker');
      const createResponse = await send('POST', `/api/eventbridge/buses/${busName}/rules`, {
        name: lambdaRuleName,
        state: 'ENABLED',
        eventPattern: JSON.stringify({ source: [lambdaSource] }),
        targets: [{ arn: functionArn }],
      });
      expect(createResponse.status).toBe(201);
      expect(await createResponse.json()).toMatchObject({ targetError: null });

      // Act
      const putResponse = await putEvent(lambdaSource, { marker });
      const delivered = await waitForLogMessage(functionName, marker);

      // Assert
      expect(await putResponse.json()).toMatchObject({ failedEntryCount: 0 });
      expect(delivered).toBe(true);
      expect(await functionStatementIds(functionName)).toEqual([
        `AWSEvents_${busName}_${lambdaRuleName}_Target1`,
      ]);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should test an event pattern against a partial sample event', async () => {
    // Act
    const matching = await send('POST', '/api/eventbridge/test-event-pattern', {
      eventPattern: JSON.stringify({ source: [source] }),
      event: { source },
    });
    const notMatching = await send('POST', '/api/eventbridge/test-event-pattern', {
      eventPattern: JSON.stringify({ source: [source] }),
      event: { source: 'lc-eb.other' },
    });

    // Assert
    expect(await matching.json()).toEqual({ matches: true });
    expect(await notMatching.json()).toEqual({ matches: false });
  });

  it('should not deliver events while the rule is disabled', async () => {
    // Arrange
    const disableResponse = await send('POST', `${rulePath}/disable`);
    expect(disableResponse.status).toBe(204);

    try {
      // Act
      await putEvent(source, { order: 2 });
      const messages = await receive(QUIET_WAIT_SECONDS);

      // Assert
      expect(messages).toEqual([]);
    } finally {
      await send('POST', `${rulePath}/enable`);
    }
  });

  it('should update the pattern and keep the existing target', async () => {
    // Arrange
    const newPattern = JSON.stringify({ source: [source], 'detail-type': ['OrderCreated'] });

    // Act
    const updateResponse = await send('PUT', rulePath, {
      description: 'Updated by the live test',
      state: 'ENABLED',
      eventPattern: newPattern,
      targets: [{ id: 'Target1', arn: queueArn }],
      tags: { purpose: 'live-test', updated: 'yes' },
    });

    // Assert
    expect(updateResponse.status).toBe(200);
    const { rule } = (await (await send('GET', rulePath)).json()) as RuleBody;
    expect(JSON.parse(rule.eventPattern ?? '{}')).toEqual(JSON.parse(newPattern));
    expect(rule.targets.map((target) => target.id)).toEqual(['Target1']);
    expect(rule.tags).toEqual({ purpose: 'live-test', updated: 'yes' });
  });

  it('should delete a rule that has targets and then its bus', async () => {
    // Arrange
    const otherBus = uniqueName('lc-eb-bus');
    const otherRule = uniqueName('lc-eb-rule');
    await send('POST', '/api/eventbridge/buses', { name: otherBus });
    const created = await send('POST', `/api/eventbridge/buses/${otherBus}/rules`, {
      name: otherRule,
      state: 'ENABLED',
      eventPattern: JSON.stringify({ source: ['lc-eb.delete'] }),
      // A Lambda target needs a real function, because its invoke permission is added first
      targets: [{ arn: queueArn }],
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ targetError: null });

    // Act
    const deleteRule = await send(
      'DELETE',
      `/api/eventbridge/buses/${otherBus}/rules/${otherRule}`,
    );
    const deleteBus = await send('DELETE', `/api/eventbridge/buses/${otherBus}`);

    // Assert
    expect(deleteRule.status).toBe(204);
    expect(deleteBus.status).toBe(204);
    const missing = await send('GET', `/api/eventbridge/buses/${otherBus}`);
    expect(missing.status).toBe(404);
  });
});
