import {
  APIGatewayClient,
  CreateUsagePlanCommand,
  DeleteUsagePlanCommand,
  GetRestApisCommand,
  GetUsageCommand,
  GetUsagePlanCommand,
  GetUsagePlanKeysCommand,
  UpdateUsagePlanCommand,
} from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client, GetApisCommand } from '@aws-sdk/client-apigatewayv2';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createUsagePlanRoutes } from './routes.js';
import { createUsagePlansService, toUsagePlan, usagePlanPatches } from './usage-plans-service.js';

const restMock = mockClient(APIGatewayClient);
const httpMock = mockClient(ApiGatewayV2Client);
const NOW = new Date('2026-12-19T08:00:00Z');
const service = createUsagePlansService(createTestApigatewayContext(), () => NOW);
const routes = new Hono().route('/usage-plans', createUsagePlanRoutes(service));
const PLAN = {
  id: 'p1',
  name: 'Gold',
  description: 'Partners',
  throttle: { rateLimit: 5, burstLimit: 10 },
  quota: { limit: 100, offset: 0, period: 'DAY' as const },
  apiStages: [
    { apiId: 'a1', stage: 'dev' },
    { apiId: 'w1', stage: 'production' },
  ],
  tags: {},
};

beforeEach(() => {
  restMock.reset();
  restMock.on(GetRestApisCommand).resolves({ items: [{ id: 'a1', name: 'shop' }] });
  httpMock.reset();
  httpMock.on(GetApisCommand).resolves({
    Items: [
      { ApiId: 'h1', Name: 'orders', ProtocolType: 'HTTP', RouteSelectionExpression: '' },
      { ApiId: 'w1', Name: 'chat', ProtocolType: 'WEBSOCKET', RouteSelectionExpression: '' },
    ] as never,
  });
});

describe('usage plans service', () => {
  it('should name the REST or WebSocket API of each stage', async () => {
    // Arrange
    restMock.on(GetUsagePlanCommand).resolves(PLAN);

    // Act
    const plan = await service.getUsagePlan('p1');

    // Assert
    expect(plan).toMatchObject({
      throttle: { rateLimit: 5, burstLimit: 10 },
      quota: { limit: 100, period: 'DAY', offset: 0 },
      apiStages: [
        { apiId: 'a1', apiName: 'shop', apiProtocol: 'REST', stage: 'dev' },
        { apiId: 'w1', apiName: 'chat', apiProtocol: 'WEBSOCKET', stage: 'production' },
      ],
    });
  });

  it('should send both limits of a changed throttle and remove a cleared quota', () => {
    // Arrange
    const current = toUsagePlan(PLAN, new Map());

    // Act
    const patches = usagePlanPatches(current, {
      name: 'Gold',
      description: 'Partners',
      throttle: { rateLimit: 7.5, burstLimit: 10 },
      quota: null,
    });

    // Assert
    expect(patches).toEqual([
      { op: 'replace', path: '/throttle/rateLimit', value: '7.5' },
      { op: 'remove', path: '/quota' },
    ]);
  });

  it('should keep the limits that the input leaves out', () => {
    // Act
    const patches = usagePlanPatches(toUsagePlan(PLAN, new Map()), {
      throttle: { burstLimit: 20 },
    });

    // Assert
    expect(patches).toEqual([{ op: 'replace', path: '/throttle/burstLimit', value: '20' }]);
  });

  it.each([
    ['take away an offset that the new period does not have', 'DAY', 3, ['offset', 'period']],
    ['take away an offset past the end of the new period', 'WEEK', 20, ['offset', 'period']],
    ['keep an offset that fits the new period', 'WEEK', 3, ['period']],
  ] as const)('should %s', (_case, period, offset, changed) => {
    // Arrange
    const current = toUsagePlan(
      { ...PLAN, quota: { limit: 100, period: 'MONTH', offset } },
      new Map(),
    );

    // Act
    const patches = usagePlanPatches(current, { quota: { period } });

    // Assert
    expect(patches).toEqual(
      changed.map((name) => ({
        op: 'replace',
        path: `/quota/${name}`,
        value: name === 'offset' ? '0' : period,
      })),
    );
  });

  it('should refuse a single limit when throttling was removed since the page was opened', () => {
    // Arrange
    const current = toUsagePlan({ ...PLAN, throttle: undefined }, new Map());

    // Act and assert
    expect(() => usagePlanPatches(current, { throttle: { burstLimit: 20 } })).toThrow(
      /The throttle limits of the usage plan changed since you opened this page/,
    );
  });

  it('should refuse to turn throttling on over limits that were set elsewhere', () => {
    // Arrange
    const input = { throttle: { rateLimit: 1, burstLimit: 1 }, loaded: { throttle: false } };

    // Act and assert
    expect(() => usagePlanPatches(toUsagePlan(PLAN, new Map()), input)).toThrow(
      /The throttle limits of the usage plan changed since you opened this page/,
    );
  });

  it('should set a quota on a plan that had none', () => {
    // Arrange
    const current = toUsagePlan({ ...PLAN, quota: undefined, throttle: undefined }, new Map());

    // Act
    const patches = usagePlanPatches(current, {
      name: 'Silver',
      description: '',
      throttle: null,
      quota: { limit: 5, period: 'WEEK' },
    });

    // Assert
    expect(patches).toEqual([
      { op: 'replace', path: '/name', value: 'Silver' },
      { op: 'replace', path: '/description', value: '' },
      { op: 'replace', path: '/quota/limit', value: '5' },
      { op: 'replace', path: '/quota/period', value: 'WEEK' },
    ]);
  });

  it('should remove the API stages before deleting a plan', async () => {
    // Arrange
    restMock.on(GetUsagePlanCommand).resolves(PLAN);
    restMock.on(UpdateUsagePlanCommand).resolves({});
    restMock.on(DeleteUsagePlanCommand).resolves({});

    // Act
    await service.deleteUsagePlan('p1');

    // Assert
    expect(restMock.commandCalls(UpdateUsagePlanCommand)[0]?.args[0].input.patchOperations).toEqual(
      [
        { op: 'remove', path: '/apiStages', value: 'a1:dev' },
        { op: 'remove', path: '/apiStages', value: 'w1:production' },
      ],
    );
    expect(restMock.commandCalls(DeleteUsagePlanCommand)).toHaveLength(1);
  });

  it("should add today's usage to each key of the plan", async () => {
    // Arrange
    restMock.on(GetUsagePlanKeysCommand).resolves({
      items: [
        { id: 'k1', name: 'mobile', type: 'API_KEY' },
        { id: 'k2', name: 'admin', type: 'API_KEY' },
      ],
    });
    restMock.on(GetUsageCommand).resolves({ items: { k1: [[2, 98]] } });

    // Act
    const keys = await service.listUsagePlanKeys('p1');

    // Assert
    expect(keys).toEqual([
      { id: 'k2', name: 'admin', type: 'API_KEY', usedToday: null, remaining: null },
      { id: 'k1', name: 'mobile', type: 'API_KEY', usedToday: 2, remaining: 98 },
    ]);
    expect(restMock.commandCalls(GetUsageCommand)[0]?.args[0].input).toMatchObject({
      startDate: '2026-12-19',
      endDate: '2026-12-19',
    });
  });
});

describe('usage plan routes', () => {
  it('should create a plan with its stages', async () => {
    // Arrange
    restMock.on(CreateUsagePlanCommand).resolves(PLAN);

    // Act
    const response = await routes.request('/usage-plans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Gold',
        description: 'Partners',
        throttle: { rateLimit: 5, burstLimit: 10 },
        quota: { limit: 100, period: 'DAY' },
        apiStages: [{ apiId: 'a1', stage: 'dev' }],
        tags: {},
      }),
    });

    // Assert
    expect(response.status).toBe(201);
    expect(restMock.commandCalls(CreateUsagePlanCommand)[0]?.args[0].input).toMatchObject({
      apiStages: [{ apiId: 'a1', stage: 'dev' }],
      quota: { limit: 100, period: 'DAY' },
    });
  });

  it('should refuse a throttle with a zero burst', async () => {
    // Act
    const response = await routes.request('/usage-plans/p1', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Gold',
        description: '',
        throttle: { rateLimit: 5, burstLimit: 0 },
        quota: null,
      }),
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should remove an API stage named in the query', async () => {
    // Arrange
    restMock.on(UpdateUsagePlanCommand).resolves({});
    restMock.on(GetUsagePlanCommand).resolves({ ...PLAN, apiStages: [] });

    // Act
    const response = await routes.request('/usage-plans/p1/api-stages?apiId=a1&stage=dev', {
      method: 'DELETE',
    });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateUsagePlanCommand)[0]?.args[0].input.patchOperations).toEqual(
      [{ op: 'remove', path: '/apiStages', value: 'a1:dev' }],
    );
  });
});
