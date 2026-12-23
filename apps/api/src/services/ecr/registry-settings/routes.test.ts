import {
  DescribeImageReplicationStatusCommand,
  DescribeRegistryCommand,
  ECRClient,
  GetRegistryPolicyCommand,
  GetRegistryScanningConfigurationCommand,
  PutRegistryScanningConfigurationCommand,
  PutReplicationConfigurationCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import { createRegistrySettingsService } from './registry-settings-service.js';
import { createRegistrySettingsRoutes } from './routes.js';

const REGISTRY_ID = '000000000000';
const SCANNING_PATH = '/registry/scanning';
const REPLICATION_PATH = '/registry/replication';

const ecrMock = mockClient(ECRClient);
const routes = new Hono()
  .route(
    '/',
    createRegistrySettingsRoutes(
      createRegistrySettingsService(() => new ECRClient({ region: 'us-east-1' })),
    ),
  )
  .onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

async function put(path: string, body: unknown): Promise<Response> {
  return routes.request(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => ecrMock.reset());

describe('ECR registry settings routes', () => {
  it('should answer null when the registry has no policy', async () => {
    // Arrange
    ecrMock.on(GetRegistryPolicyCommand).rejects(
      Object.assign(new Error('none'), {
        name: 'RegistryPolicyNotFoundException',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await routes.request('/registry/policy');

    // Assert
    expect(await response.json()).toEqual({ policy: null });
  });

  it('should refuse a registry policy that is no JSON object', async () => {
    expect((await put('/registry/policy', { policy: '[]' })).status).toBe(400);
  });

  describe('scanning', () => {
    it('should sort the filters of the rules by how often they scan', async () => {
      // Arrange
      ecrMock.on(GetRegistryScanningConfigurationCommand).resolves({
        scanningConfiguration: {
          scanType: 'ENHANCED',
          rules: [
            {
              scanFrequency: 'CONTINUOUS_SCAN',
              repositoryFilters: [{ filter: 'prod/*', filterType: 'WILDCARD' }],
            },
            {
              scanFrequency: 'SCAN_ON_PUSH',
              repositoryFilters: [{ filter: '*', filterType: 'WILDCARD' }],
            },
          ],
        },
      });

      // Act
      const response = await routes.request(SCANNING_PATH);

      // Assert
      expect(await response.json()).toEqual({
        scanning: {
          scanType: 'ENHANCED',
          continuousScanFilters: ['prod/*'],
          scanOnPushFilters: ['*'],
        },
      });
    });

    it('should send a rule only for a frequency that has filters', async () => {
      // Act
      const response = await put(SCANNING_PATH, { scanType: 'BASIC', scanOnPushFilters: ['*'] });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ecrMock.commandCalls(PutRegistryScanningConfigurationCommand)[0]?.args[0].input,
      ).toEqual({
        scanType: 'BASIC',
        rules: [
          {
            scanFrequency: 'SCAN_ON_PUSH',
            repositoryFilters: [{ filter: '*', filterType: 'WILDCARD' }],
          },
        ],
      });
    });

    it.each([
      [
        'continuous filters for basic scanning',
        { scanType: 'BASIC', continuousScanFilters: ['*'] },
      ],
      ['an upper case filter', { scanType: 'BASIC', scanOnPushFilters: ['Prod*'] }],
      [
        'more than 100 filters',
        {
          scanType: 'ENHANCED',
          continuousScanFilters: ['*'],
          scanOnPushFilters: Array.from({ length: 100 }, (_, index) => `team-${index}`),
        },
      ],
    ])('should answer 400 for %s', async (_case, body) => {
      expect((await put(SCANNING_PATH, body)).status).toBe(400);
    });
  });

  describe('replication', () => {
    it('should answer the rules with the ID of this registry', async () => {
      // Arrange
      ecrMock.on(DescribeRegistryCommand).resolves({
        registryId: REGISTRY_ID,
        replicationConfiguration: {
          rules: [
            {
              destinations: [{ region: 'eu-west-1', registryId: REGISTRY_ID }],
              repositoryFilters: [{ filter: 'prod/', filterType: 'PREFIX_MATCH' }],
            },
          ],
        },
      });

      // Act
      const response = await routes.request(REPLICATION_PATH);

      // Assert
      expect(await response.json()).toEqual({
        replication: {
          registryId: REGISTRY_ID,
          rules: [
            {
              destinations: [{ region: 'eu-west-1', registryId: REGISTRY_ID }],
              prefixFilters: ['prod/'],
            },
          ],
        },
      });
    });

    it('should leave the filters of a rule for every repository out', async () => {
      // Arrange
      const destinations = [{ region: 'eu-west-1', registryId: REGISTRY_ID }];

      // Act
      const response = await put(REPLICATION_PATH, { rules: [{ destinations }] });

      // Assert
      expect(response.status).toBe(204);
      expect(ecrMock.commandCalls(PutReplicationConfigurationCommand)[0]?.args[0].input).toEqual({
        replicationConfiguration: { rules: [{ destinations, repositoryFilters: undefined }] },
      });
    });

    it.each([
      ['a rule without a destination', { destinations: [] }],
      ['a short account ID', { destinations: [{ region: 'eu-west-1', registryId: '1' }] }],
      ['a name that is no Region', { destinations: [{ region: 'mars', registryId: REGISTRY_ID }] }],
    ])('should answer 400 for %s', async (_case, rule) => {
      expect((await put(REPLICATION_PATH, { rules: [rule] })).status).toBe(400);
    });

    it('should answer where an image was copied to', async () => {
      // Arrange
      ecrMock.on(DescribeImageReplicationStatusCommand).resolves({
        replicationStatuses: [{ region: 'eu-west-1', registryId: REGISTRY_ID, status: 'COMPLETE' }],
      });

      // Act
      const response = await routes.request(
        `/repositories/${encodeURIComponent('team/web')}/images/sha256:abc/replication`,
      );

      // Assert
      expect(await response.json()).toEqual({
        replicationStatuses: [
          { region: 'eu-west-1', registryId: REGISTRY_ID, status: 'COMPLETE', failureCode: null },
        ],
      });
      expect(ecrMock.commandCalls(DescribeImageReplicationStatusCommand)[0]?.args[0].input).toEqual(
        { repositoryName: 'team/web', imageId: { imageDigest: 'sha256:abc' } },
      );
    });
  });
});
