import { Readable } from 'node:stream';
import { AmplifyClient, GenerateAccessLogsCommand } from '@aws-sdk/client-amplify';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callRoute,
  createTestApp,
  createTestContext,
  TEST_EMULATOR_ENDPOINT,
} from '../amplify-test-utils.js';
import { parseAccessLogCsv, type AccessLogEntryDto } from './access-logs-service.js';
import { createMonitoringRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const CSV = [
  'date,time,x-edge-location,sc-status,cs(User-Agent),x-host-header',
  '2026-12-09,10:00:01,IAD,200,Mozilla/5.0%20(X11),main.d1a2b3c4.amplifyapp.com',
  '2026-12-09,10:00:02,IAD,404,"curl, 8.0",main.d1a2b3c4.amplifyapp.com',
  '',
].join('\n');
const amplifyMock = mockClient(AmplifyClient);

interface Body {
  accessLogs?: AccessLogEntryDto[];
  csv?: string;
  error?: { code: string; message: string };
}

const REQUEST = {
  domainName: 'd1a2b3c4.amplifyapp.com',
  startTime: '2026-12-09T10:00:00Z',
  endTime: '2026-12-09T11:00:00Z',
};

function httpReturning(text: string) {
  const handle = vi.fn(async () => ({
    response: { statusCode: 200, headers: {}, body: Readable.from([Buffer.from(text)]) },
  }));
  return { handle, http: { handle } as unknown as NodeHttpHandler };
}

beforeEach(() => {
  amplifyMock.reset();
});

describe('parseAccessLogCsv', () => {
  it('should pick the table columns by their header names, quoted fields included', () => {
    expect(parseAccessLogCsv(CSV)).toEqual([
      {
        date: '2026-12-09',
        time: '10:00:01',
        hostHeader: 'main.d1a2b3c4.amplifyapp.com',
        status: '200',
        userAgent: 'Mozilla/5.0%20(X11)',
      },
      {
        date: '2026-12-09',
        time: '10:00:02',
        hostHeader: 'main.d1a2b3c4.amplifyapp.com',
        status: '404',
        userAgent: 'curl, 8.0',
      },
    ]);
  });

  it('should answer no entries for an empty log', () => {
    expect(parseAccessLogCsv('')).toEqual([]);
  });
});

describe('Amplify access logs route', () => {
  it('should read the generated CSV from the emulator and answer its entries', async () => {
    // Arrange
    const { handle, http } = httpReturning(CSV);
    const app = createTestApp(
      createMonitoringRoutes,
      createTestContext({ emulatorHttp: () => http }),
    );
    amplifyMock
      .on(GenerateAccessLogsCommand)
      .resolves({ logUrl: `${TEST_EMULATOR_ENDPOINT}/logs/access.csv?X-Amz-Signature=x` });

    // Act
    const { status, body } = await callRoute<Body>(
      app,
      `/apps/${APP_ID}/access-logs`,
      'POST',
      REQUEST,
    );

    // Assert
    expect(status).toBe(200);
    expect(body?.accessLogs).toHaveLength(2);
    expect(body?.csv).toBe(CSV);
    expect(handle).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(body)).not.toContain('X-Amz-Signature');
    expect(amplifyMock.commandCalls(GenerateAccessLogsCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      domainName: REQUEST.domainName,
      startTime: new Date(REQUEST.startTime),
      endTime: new Date(REQUEST.endTime),
    });
  });

  it('should never fetch a log URL on another host', async () => {
    // Arrange
    const { handle, http } = httpReturning(CSV);
    const app = createTestApp(
      createMonitoringRoutes,
      createTestContext({ emulatorHttp: () => http }),
    );
    amplifyMock
      .on(GenerateAccessLogsCommand)
      .resolves({ logUrl: 'https://bucket.s3.amazonaws.com/access.csv' });

    // Act
    const { status } = await callRoute(app, `/apps/${APP_ID}/access-logs`, 'POST', REQUEST);

    // Assert
    expect(status).toBe(500);
    expect(handle).not.toHaveBeenCalled();
  });

  it('should answer unsupported while the emulator does not implement the operation', async () => {
    amplifyMock.on(GenerateAccessLogsCommand).rejects(
      Object.assign(new Error('operation GenerateAccessLogs is scaffolded'), {
        name: 'NotImplemented',
        $metadata: { httpStatusCode: 501 },
      }),
    );

    const { status, body } = await callRoute<Body>(
      createTestApp(createMonitoringRoutes),
      `/apps/${APP_ID}/access-logs`,
      'POST',
      REQUEST,
    );

    expect(status).toBe(501);
    expect(body?.error?.code).toBe('UNSUPPORTED');
  });

  it('should refuse a range longer than two weeks', async () => {
    const { status } = await callRoute(
      createTestApp(createMonitoringRoutes),
      `/apps/${APP_ID}/access-logs`,
      'POST',
      { ...REQUEST, endTime: '2026-12-24T10:00:00Z' },
    );

    expect(status).toBe(400);
  });
});
