import {
  BatchGetRepositoryScanningConfigurationCommand,
  DescribeImageScanFindingsCommand,
  ECRClient,
  StartImageScanCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import { createScanningRoutes } from './routes.js';
import { createScanningService } from './scanning-service.js';

const REPOSITORY = 'team/app';
const DIGEST = `sha256:${'a'.repeat(64)}`;
const REPOSITORY_PATH = `/repositories/${encodeURIComponent(REPOSITORY)}`;
const SCAN_PATH = `${REPOSITORY_PATH}/images/${encodeURIComponent(DIGEST)}/scan`;

const ecrMock = mockClient(ECRClient);
const routes = new Hono()
  .route(
    '/',
    createScanningRoutes(createScanningService(() => new ECRClient({ region: 'us-east-1' }))),
  )
  .onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

function sdkError(name: string): Error {
  return Object.assign(new Error(name), { name, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => ecrMock.reset());

describe('ECR scanning routes', () => {
  it('should answer how often a repository is scanned', async () => {
    // Arrange
    ecrMock.on(BatchGetRepositoryScanningConfigurationCommand).resolves({
      scanningConfigurations: [
        {
          repositoryName: REPOSITORY,
          scanOnPush: true,
          scanFrequency: 'SCAN_ON_PUSH',
          appliedScanFilters: [{ filter: 'team/*', filterType: 'WILDCARD' }],
        },
      ],
    });

    // Act
    const response = await routes.request(`${REPOSITORY_PATH}/scan-settings`);

    // Assert
    expect(await response.json()).toEqual({
      scanSettings: { scanFrequency: 'SCAN_ON_PUSH', appliedFilters: ['team/*'] },
    });
  });

  it('should answer 404 for the settings of a missing repository', async () => {
    // Arrange
    ecrMock.on(BatchGetRepositoryScanningConfigurationCommand).resolves({
      scanningConfigurations: [],
      failures: [{ repositoryName: REPOSITORY, failureCode: 'REPOSITORY_NOT_FOUND' }],
    });

    // Act
    const response = await routes.request(`${REPOSITORY_PATH}/scan-settings`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should start a scan of one image', async () => {
    // Arrange
    ecrMock.on(StartImageScanCommand).resolves({});

    // Act
    const response = await routes.request(SCAN_PATH, { method: 'POST' });

    // Assert
    expect(response.status).toBe(204);
    expect(ecrMock.commandCalls(StartImageScanCommand)[0]?.args[0].input).toEqual({
      repositoryName: REPOSITORY,
      imageId: { imageDigest: DIGEST },
    });
  });

  it('should answer the scan with the findings of every page', async () => {
    // Arrange
    const completedAt = new Date('2026-12-01T10:00:00.000Z');
    ecrMock
      .on(DescribeImageScanFindingsCommand, { nextToken: undefined })
      .resolves({
        imageScanStatus: { status: 'COMPLETE', description: 'The scan was completed.' },
        nextToken: 'next',
        imageScanFindings: {
          imageScanCompletedAt: completedAt,
          findingSeverityCounts: { HIGH: 2 },
          findings: [
            {
              name: 'CVE-2026-0001',
              severity: 'HIGH',
              description: 'Overflow',
              uri: 'https://example.com/CVE-2026-0001',
              attributes: [
                { key: 'package_name', value: 'zlib' },
                { key: 'package_version', value: '1.2' },
              ],
            },
          ],
        },
      })
      .on(DescribeImageScanFindingsCommand, { nextToken: 'next' })
      .resolves({
        imageScanStatus: { status: 'COMPLETE' },
        imageScanFindings: { findings: [{ name: 'CVE-2026-0002' }] },
      });

    // Act
    const response = await routes.request(SCAN_PATH);

    // Assert
    expect(await response.json()).toEqual({
      scan: {
        status: 'COMPLETE',
        description: 'The scan was completed.',
        completedAt: completedAt.toISOString(),
        severityCounts: { HIGH: 2 },
        findings: [
          {
            name: 'CVE-2026-0001',
            severity: 'HIGH',
            description: 'Overflow',
            uri: 'https://example.com/CVE-2026-0001',
            packageName: 'zlib',
            packageVersion: '1.2',
          },
          {
            name: 'CVE-2026-0002',
            severity: 'UNDEFINED',
            description: null,
            uri: null,
            packageName: null,
            packageVersion: null,
          },
        ],
      },
    });
  });

  it('should answer null for an image that was never scanned, and 404 for a missing image', async () => {
    // Arrange
    ecrMock
      .on(DescribeImageScanFindingsCommand)
      .rejectsOnce(sdkError('ScanNotFoundException'))
      .rejectsOnce(sdkError('ImageNotFoundException'));

    // Act
    const neverScanned = await routes.request(SCAN_PATH);
    const missing = await routes.request(SCAN_PATH);

    // Assert
    expect(await neverScanned.json()).toEqual({ scan: null });
    expect(missing.status).toBe(404);
  });
});
