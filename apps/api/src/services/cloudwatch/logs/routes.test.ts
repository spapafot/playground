import { describe, expect, it, vi } from 'vitest';
import type { LogsService } from './logs-service.js';
import { createLogsRoutes } from './routes.js';

const GROUP_NAME = '/aws/lambda/orders';
const STREAM_NAME = '2026/11/14/[$LATEST]abc123';
const HTTP_NO_CONTENT = 204;

function createServiceStub() {
  return {
    listLogGroups: vi.fn().mockResolvedValue([{ name: GROUP_NAME }]),
    getLogGroup: vi.fn().mockResolvedValue({ name: GROUP_NAME, tags: {} }),
    createLogGroup: vi.fn().mockResolvedValue(undefined),
    deleteLogGroup: vi.fn().mockResolvedValue(undefined),
    setRetention: vi.fn().mockResolvedValue(undefined),
    setDeletionProtection: vi.fn().mockResolvedValue(undefined),
    setTags: vi.fn().mockResolvedValue(undefined),
    listLogStreams: vi.fn().mockResolvedValue({ logStreams: [], nextToken: null }),
    createLogStream: vi.fn().mockResolvedValue(undefined),
    deleteLogStream: vi.fn().mockResolvedValue(undefined),
    getLogEvents: vi
      .fn()
      .mockResolvedValue({ events: [], nextForwardToken: 'f', nextBackwardToken: 'b' }),
    filterLogEvents: vi.fn().mockResolvedValue({ events: [], nextToken: null }),
  };
}

function createApp(service = createServiceStub()) {
  return { service, routes: createLogsRoutes(service as unknown as LogsService) };
}

async function call(
  routes: ReturnType<typeof createLogsRoutes>,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody };
}

function groupPath(name = GROUP_NAME): string {
  return `/log-groups/${encodeURIComponent(name)}`;
}

function streamPath(groupName = GROUP_NAME, streamName = STREAM_NAME): string {
  return `${groupPath(groupName)}/streams/${encodeURIComponent(streamName)}`;
}

describe('CloudWatch Logs routes', () => {
  describe('GET /log-groups', () => {
    it('should answer the groups under a plural key', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, '/log-groups');

      // Assert
      expect(response).toEqual({ status: 200, body: { logGroups: [{ name: GROUP_NAME }] } });
    });
  });

  describe('POST /log-groups', () => {
    it('should create the group and answer 201 with its name', async () => {
      // Arrange
      const { routes, service } = createApp();
      const input = {
        name: GROUP_NAME,
        retentionInDays: 14,
        logGroupClass: 'INFREQUENT_ACCESS',
        deletionProtection: true,
        tags: { team: 'orders' },
      };

      // Act
      const response = await call(routes, '/log-groups', 'POST', input);

      // Assert
      expect(response).toEqual({ status: 201, body: { name: GROUP_NAME } });
      expect(service.createLogGroup).toHaveBeenCalledWith(input);
    });

    it('should answer 400 when the name has characters log groups do not allow', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, '/log-groups', 'POST', { name: 'bad name!' });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(service.createLogGroup).not.toHaveBeenCalled();
    });

    it('should answer 400 when the retention is not one CloudWatch offers', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, '/log-groups', 'POST', {
        name: GROUP_NAME,
        retentionInDays: 8,
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should answer 400 when the log class is unknown', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, '/log-groups', 'POST', {
        name: GROUP_NAME,
        logGroupClass: 'COLD',
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('log group paths', () => {
    it('should decode a name with slashes when the group is read', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, groupPath());

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ logGroup: { name: GROUP_NAME, tags: {} } });
      expect(service.getLogGroup).toHaveBeenCalledWith(GROUP_NAME);
    });

    it('should delete the group and answer 204', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, groupPath(), 'DELETE');

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(service.deleteLogGroup).toHaveBeenCalledWith(GROUP_NAME);
    });

    it('should set the retention, null meaning never expire', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${groupPath()}/retention`, 'PUT', {
        retentionInDays: null,
      });

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(service.setRetention).toHaveBeenCalledWith(GROUP_NAME, null);
    });

    it('should answer 400 when the retention body is missing its value', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${groupPath()}/retention`, 'PUT', {});

      // Assert
      expect(response.status).toBe(400);
      expect(service.setRetention).not.toHaveBeenCalled();
    });

    it('should change deletion protection', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${groupPath()}/deletion-protection`, 'PUT', {
        enabled: true,
      });

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(service.setDeletionProtection).toHaveBeenCalledWith(GROUP_NAME, true);
    });

    it('should replace the tags', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const body = { tags: { env: 'dev' }, loaded: { env: 'prod' } };
      const response = await call(routes, `${groupPath()}/tags`, 'PUT', body);

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(service.setTags).toHaveBeenCalledWith(GROUP_NAME, body);
    });
  });

  describe('log stream paths', () => {
    it('should pass the token and prefix when streams are listed', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${groupPath()}/streams?nextToken=abc&prefix=2026%2F`);

      // Assert
      expect(response).toEqual({ status: 200, body: { logStreams: [], nextToken: null } });
      expect(service.listLogStreams).toHaveBeenCalledWith(GROUP_NAME, {
        nextToken: 'abc',
        prefix: '2026/',
      });
    });

    it('should create a stream whose name holds [$LATEST] and slashes', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${groupPath()}/streams`, 'POST', { name: STREAM_NAME });

      // Assert
      expect(response).toEqual({ status: 201, body: { name: STREAM_NAME } });
      expect(service.createLogStream).toHaveBeenCalledWith(GROUP_NAME, STREAM_NAME);
    });

    it('should answer 400 when a stream name holds a colon', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, `${groupPath()}/streams`, 'POST', { name: 'a:b' });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should decode both names when a stream is deleted', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, streamPath(), 'DELETE');

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(service.deleteLogStream).toHaveBeenCalledWith(GROUP_NAME, STREAM_NAME);
    });
  });

  describe('GET /log-groups/:name/streams/:stream/events', () => {
    it('should parse the paging query into typed options', async () => {
      // Arrange
      const { routes, service } = createApp();
      const query = 'startFromHead=true&nextToken=b%2F123&startTime=1000&endTime=2000&limit=50';

      // Act
      const response = await call(routes, `${streamPath()}/events?${query}`);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: { events: [], nextForwardToken: 'f', nextBackwardToken: 'b' },
      });
      expect(service.getLogEvents).toHaveBeenCalledWith(GROUP_NAME, STREAM_NAME, {
        startFromHead: true,
        nextToken: 'b/123',
        startTime: 1000,
        endTime: 2000,
        limit: 50,
      });
    });

    it('should answer 400 when the limit is above 10000', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${streamPath()}/events?limit=10001`);

      // Assert
      expect(response.status).toBe(400);
      expect(service.getLogEvents).not.toHaveBeenCalled();
    });

    it('should answer 400 when a time is not a number', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, `${streamPath()}/events?startTime=yesterday`);

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('GET /log-groups/:name/events', () => {
    it('should collect repeated logStreamName parameters into a list', async () => {
      // Arrange
      const { routes, service } = createApp();
      const pattern = encodeURIComponent('{ $.level = "ERROR" }');
      const query = `filterPattern=${pattern}&logStreamName=a&logStreamName=${encodeURIComponent(STREAM_NAME)}&limit=100`;

      // Act
      const response = await call(routes, `${groupPath()}/events?${query}`);

      // Assert
      expect(response).toEqual({ status: 200, body: { events: [], nextToken: null } });
      expect(service.filterLogEvents).toHaveBeenCalledWith(GROUP_NAME, {
        filterPattern: '{ $.level = "ERROR" }',
        logStreamNames: ['a', STREAM_NAME],
        limit: 100,
      });
    });

    it('should turn a single logStreamName into a one-item list', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      await call(routes, `${groupPath()}/events?logStreamName=only&nextToken=t`);

      // Assert
      expect(service.filterLogEvents).toHaveBeenCalledWith(GROUP_NAME, {
        logStreamNames: ['only'],
        nextToken: 't',
      });
    });

    it('should search every stream when no stream name is given', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      await call(routes, `${groupPath()}/events`);

      // Assert
      expect(service.filterLogEvents).toHaveBeenCalledWith(GROUP_NAME, {
        logStreamNames: undefined,
      });
    });
  });
});
