import { describe, expect, it, vi } from 'vitest';
import type { EventBridgeService } from './eventbridge-service.js';
import { createEventBridgeRoutes } from './routes.js';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';

function createRoutes() {
  const service = {
    deleteEventBus: vi.fn(async () => {}),
    createRule: vi.fn(async () => ({ arn: 'arn:rule', targetError: null })),
    putEvents: vi.fn(async () => ({ failedEntryCount: 0, entries: [] })),
  };
  const routes = createEventBridgeRoutes(service as unknown as EventBridgeService);
  return { routes, service };
}

function postJson(path: string, body: unknown): [string, RequestInit] {
  return [
    path,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  ];
}

const validRule = {
  name: 'order-created',
  state: 'ENABLED',
  eventPattern: '{"source":["orders"]}',
  targets: [{ arn: QUEUE_ARN }],
};

describe('EventBridge routes', () => {
  it('should refuse to delete the default bus without calling the emulator', async () => {
    // Arrange
    const { routes, service } = createRoutes();

    // Act
    const response = await routes.request('/buses/default', { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'ValidationException', message: "The default event bus can't be deleted." },
    });
    expect(service.deleteEventBus).not.toHaveBeenCalled();
  });

  it('should create a valid rule on the bus from the path', async () => {
    // Arrange
    const { routes, service } = createRoutes();

    // Act
    const response = await routes.request(...postJson('/buses/orders-bus/rules', validRule));

    // Assert
    expect(response.status).toBe(201);
    expect(service.createRule).toHaveBeenCalledWith('orders-bus', validRule);
  });

  it.each([
    ['both a pattern and a schedule', { ...validRule, scheduleExpression: 'rate(5 minutes)' }],
    ['neither a pattern nor a schedule', { ...validRule, eventPattern: undefined }],
    ['a pattern that is not a JSON object', { ...validRule, eventPattern: '["orders"]' }],
    ['no targets', { ...validRule, targets: [] }],
    [
      'six targets',
      { ...validRule, targets: Array.from({ length: 6 }, () => ({ arn: QUEUE_ARN })) },
    ],
    [
      'a FIFO queue target without a message group ID',
      { ...validRule, targets: [{ arn: `${QUEUE_ARN}.fifo` }] },
    ],
    [
      'an event bus target without a role',
      { ...validRule, targets: [{ arn: 'arn:aws:events:us-east-1:000000000000:event-bus/x' }] },
    ],
    ['a target ID with spaces', { ...validRule, targets: [{ id: 'bad id', arn: QUEUE_ARN }] }],
    [
      'two targets with the same ID',
      {
        ...validRule,
        targets: [
          { id: 'T', arn: QUEUE_ARN },
          { id: 'T', arn: QUEUE_ARN },
        ],
      },
    ],
  ])('should reject a rule with %s', async (_case, body) => {
    // Arrange
    const { routes, service } = createRoutes();

    // Act
    const response = await routes.request(...postJson('/buses/default/rules', body));

    // Assert
    expect(response.status).toBe(400);
    expect(service.createRule).not.toHaveBeenCalled();
  });

  it('should reject a schedule rule on a custom bus before calling the emulator', async () => {
    // Arrange
    const { routes, service } = createRoutes();
    const scheduleRule = {
      ...validRule,
      eventPattern: undefined,
      scheduleExpression: 'rate(5 minutes)',
    };

    // Act
    const response = await routes.request(...postJson('/buses/orders-bus/rules', scheduleRule));

    // Assert
    expect(response.status).toBe(400);
    expect(service.createRule).not.toHaveBeenCalled();
  });

  it('should reject more than ten event entries', async () => {
    // Arrange
    const { routes, service } = createRoutes();
    const entry = {
      eventBusName: 'default',
      source: 'orders',
      detailType: 'Created',
      detail: '{}',
    };

    // Act
    const response = await routes.request(
      ...postJson('/events', { entries: Array.from({ length: 11 }, () => entry) }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(service.putEvents).not.toHaveBeenCalled();
  });

  it('should reject events with a reserved aws. source', async () => {
    // Arrange
    const { routes, service } = createRoutes();

    // Act
    const response = await routes.request(
      ...postJson('/events', {
        entries: [{ eventBusName: 'default', source: 'aws.s3', detailType: 'X', detail: '{}' }],
      }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(service.putEvents).not.toHaveBeenCalled();
  });
});
