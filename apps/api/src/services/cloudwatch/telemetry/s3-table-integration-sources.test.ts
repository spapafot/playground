import {
  AssociateSourceToS3TableIntegrationCommand,
  CloudWatchLogsClient,
  DisassociateSourceFromS3TableIntegrationCommand,
  ListSourcesForS3TableIntegrationCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createS3TableIntegrationSourceRoutes } from './s3-table-integration-sources-routes.js';
import {
  createS3TableIntegrationSourcesService,
  type S3TableIntegrationSourcesService,
} from './s3-table-integration-sources-service.js';

const logsMock = mockClient(CloudWatchLogsClient);
const getLogs = () => new CloudWatchLogsClient({ region: 'us-east-1' });

const INTEGRATION_ARN =
  'arn:aws:observabilityadmin:us-east-1:000000000000:s3tableintegration/0123456789abcdef';
const IDENTIFIER = '00000000-0000-4000-8000-000000000001';
const SECOND_IDENTIFIER = '00000000-0000-4000-8000-000000000002';
const CREATED_MS = Date.UTC(2026, 0, 2, 3, 4, 5);
const SOURCES_PATH = `/telemetry/s3-table-integrations/${encodeURIComponent(INTEGRATION_ARN)}/sources`;

function createService() {
  return createS3TableIntegrationSourcesService(getLogs);
}

beforeEach(() => {
  logsMock.reset();
});

describe('createS3TableIntegrationSourcesService', () => {
  it('should list the data sources of every page with their status and creation time', async () => {
    // Arrange
    logsMock
      .on(ListSourcesForS3TableIntegrationCommand, { integrationArn: INTEGRATION_ARN })
      .resolvesOnce({
        sources: [
          {
            identifier: IDENTIFIER,
            dataSource: { name: 'amazon_vpc', type: 'flow' },
            status: 'ACTIVE',
            createdTimeStamp: CREATED_MS,
          },
        ],
        nextToken: 'page-2',
      })
      .resolvesOnce({
        sources: [
          {
            identifier: SECOND_IDENTIFIER,
            dataSource: { name: 'aws_cloudtrail' },
            status: 'DATA_SOURCE_DELETE_IN_PROGRESS',
            statusReason: 'Deleting data',
          },
        ],
      });

    // Act
    const sources = await createService().listSources(INTEGRATION_ARN);

    // Assert
    expect(sources).toEqual([
      {
        identifier: IDENTIFIER,
        name: 'amazon_vpc',
        type: 'flow',
        status: 'ACTIVE',
        statusReason: null,
        created: new Date(CREATED_MS).toISOString(),
      },
      {
        identifier: SECOND_IDENTIFIER,
        name: 'aws_cloudtrail',
        type: '',
        status: 'DATA_SOURCE_DELETE_IN_PROGRESS',
        statusReason: 'Deleting data',
        created: null,
      },
    ]);
    expect(
      logsMock.commandCalls(ListSourcesForS3TableIntegrationCommand)[1]?.args[0].input,
    ).toEqual({ integrationArn: INTEGRATION_ARN, nextToken: 'page-2' });
  });

  it('should report a missing integration as not found', async () => {
    // Arrange
    logsMock.on(ListSourcesForS3TableIntegrationCommand).rejects(
      Object.assign(new Error(`Integration not found: ${INTEGRATION_ARN}`), {
        name: 'ValidationException',
      }),
    );

    // Act
    const listing = createService().listSources(INTEGRATION_ARN);

    // Assert
    await expect(listing).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      $metadata: { httpStatusCode: 404 },
    });
  });

  it('should pass on other validation errors as they are', async () => {
    // Arrange
    logsMock
      .on(ListSourcesForS3TableIntegrationCommand)
      .rejects(Object.assign(new Error('Bad ARN'), { name: 'ValidationException' }));

    // Act
    const listing = createService().listSources('arn:aws:logs:us-east-1:000000000000:other');

    // Assert
    await expect(listing).rejects.toMatchObject({ name: 'ValidationException' });
  });

  it('should associate a data source by name and type and answer its identifier', async () => {
    // Arrange
    logsMock.on(AssociateSourceToS3TableIntegrationCommand).resolves({ identifier: IDENTIFIER });

    // Act
    const identifier = await createService().associateSource(INTEGRATION_ARN, {
      name: 'amazon_vpc',
      type: 'flow',
    });

    // Assert
    expect(identifier).toBe(IDENTIFIER);
    expect(
      logsMock.commandCalls(AssociateSourceToS3TableIntegrationCommand)[0]?.args[0].input,
    ).toEqual({
      integrationArn: INTEGRATION_ARN,
      dataSource: { name: 'amazon_vpc', type: 'flow' },
    });
  });

  it('should disassociate a data source by its identifier', async () => {
    // Arrange
    logsMock
      .on(DisassociateSourceFromS3TableIntegrationCommand)
      .resolves({ identifier: IDENTIFIER });

    // Act
    await createService().disassociateSource(IDENTIFIER);

    // Assert
    expect(
      logsMock.commandCalls(DisassociateSourceFromS3TableIntegrationCommand)[0]?.args[0].input,
    ).toEqual({ identifier: IDENTIFIER });
  });
});

describe('createS3TableIntegrationSourceRoutes', () => {
  function createApp() {
    const service = {
      listSources: vi.fn().mockResolvedValue([]),
      associateSource: vi.fn().mockResolvedValue(IDENTIFIER),
      disassociateSource: vi.fn().mockResolvedValue(undefined),
    };
    const routes = createS3TableIntegrationSourceRoutes(
      service as unknown as S3TableIntegrationSourcesService,
    );
    return { service, routes };
  }

  function post(routes: ReturnType<typeof createS3TableIntegrationSourceRoutes>, body: unknown) {
    return routes.request(SOURCES_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('should list the data sources of the integration its encoded ARN names', async () => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await routes.request(SOURCES_PATH);

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sources: [] });
    expect(service.listSources).toHaveBeenCalledWith(INTEGRATION_ARN);
  });

  it('should associate a data source and answer 201 with its identifier', async () => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await post(routes, { name: 'Amazon_VPC_2', type: 'flow_logs' });

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ identifier: IDENTIFIER });
    expect(service.associateSource).toHaveBeenCalledWith(INTEGRATION_ARN, {
      name: 'Amazon_VPC_2',
      type: 'flow_logs',
    });
  });

  it.each([
    ['an empty name', { name: '', type: 'flow' }],
    ['a name with a hyphen', { name: 'amazon-vpc', type: 'flow' }],
    ['the wildcard name', { name: '*', type: '*' }],
    ['no type', { name: 'amazon_vpc' }],
    ['an empty type', { name: 'amazon_vpc', type: '' }],
    ['a type in capitals', { name: 'amazon_vpc', type: 'FLOW' }],
  ])('should refuse %s', async (_case, body) => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await post(routes, body);

    // Assert
    expect(response.status).toBe(400);
    expect(service.associateSource).not.toHaveBeenCalled();
  });

  it('should remove a data source by its identifier and answer 204', async () => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await routes.request(`${SOURCES_PATH}/${IDENTIFIER}`, { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(204);
    expect(service.disassociateSource).toHaveBeenCalledWith(IDENTIFIER);
  });
});
