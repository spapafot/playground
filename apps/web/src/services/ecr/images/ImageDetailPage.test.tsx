import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createImage, createRepository, repositoryApiUrl } from '../ecr-test-data';

const repository = createRepository('web');
const image = {
  ...createImage(['v1']),
  manifest: '{"schemaVersion":2,"mediaType":"application/vnd.oci.image.manifest.v1+json"}',
};
const PAGE_PATH = `/ecr/private-registry/repositories/web/images/${encodeURIComponent(image.digest)}`;
const IMAGE_API_PATH = repositoryApiUrl('web', `/images/${encodeURIComponent(image.digest)}`);
const SCAN_API_PATH = `${IMAGE_API_PATH}/scan`;
const REPLICATION_API_PATH = `${IMAGE_API_PATH}/replication`;

function scanRoutes(
  scan: unknown,
  extra: Parameters<typeof mockApi>[0] = {},
): Parameters<typeof mockApi>[0] {
  return {
    [repositoryApiUrl('web')]: { body: { repository } },
    [IMAGE_API_PATH]: { body: { image } },
    [SCAN_API_PATH]: { body: { scan } },
    [`POST ${SCAN_API_PATH}`]: { status: 204 },
    [REPLICATION_API_PATH]: { body: { replicationStatuses: [] } },
    ...extra,
  };
}

describe('ImageDetailPage', () => {
  it('should show the image details, its pull URI and the manifest', async () => {
    // Arrange
    mockApi({
      [repositoryApiUrl('web')]: { body: { repository } },
      [repositoryApiUrl('web', `/images/${encodeURIComponent(image.digest)}`)]: {
        body: { image },
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'v1' })).toBeInTheDocument();
    expect(await screen.findByText('127.0.0.1:9297/web:v1')).toBeInTheDocument();
    expect(screen.getByText(image.digest)).toBeInTheDocument();
    expect(screen.getByText('420.85')).toBeInTheDocument();
    expect(screen.getByLabelText('Image manifest')).toHaveTextContent('"schemaVersion": 2');
  });

  it('should show where the image was replicated to', async () => {
    // Arrange
    mockApi(
      scanRoutes(null, {
        [REPLICATION_API_PATH]: {
          body: {
            replicationStatuses: [
              {
                region: 'eu-west-1',
                registryId: '000000000000',
                status: 'COMPLETE',
                failureCode: null,
              },
            ],
          },
        },
      }),
    );

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const table = await screen.findByRole('table', { name: 'Replication status' });
    expect(within(table).getByText('Europe (Ireland) eu-west-1')).toBeInTheDocument();
    expect(within(table).getByText('Complete')).toBeInTheDocument();
  });

  it('should start the first scan of an image', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(scanRoutes(null));
    renderApp(PAGE_PATH);
    expect(await screen.findByText('This image has not been scanned.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Scan' }));

    // Assert
    expect(await screen.findByText(/^The scan of v1 was started/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SCAN_API_PATH)).toHaveLength(1);
  });

  it('should show the findings of a scan from the most severe down', async () => {
    // Arrange
    const finding = { description: null, uri: null, packageName: null, packageVersion: null };
    mockApi(
      scanRoutes({
        status: 'COMPLETE',
        description: 'The scan was completed successfully.',
        completedAt: '2026-11-20T15:03:43.481Z',
        severityCounts: { LOW: 1, CRITICAL: 1 },
        findings: [
          { ...finding, name: 'CVE-low', severity: 'LOW' },
          {
            ...finding,
            name: 'CVE-critical',
            severity: 'CRITICAL',
            packageName: 'zlib',
            packageVersion: '1.2',
          },
        ],
      }),
    );

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('1 Critical, 1 Low')).toBeInTheDocument();
    expect(screen.getByText('Complete')).toBeInTheDocument();
    expect(screen.getByText('zlib:1.2')).toBeInTheDocument();
    const names = screen.getAllByText(/^CVE-/).map((element) => element.textContent);
    expect(names).toEqual(['CVE-critical', 'CVE-low']);
  });

  it('should show why a scan failed', async () => {
    // Arrange
    mockApi(
      scanRoutes({
        status: 'FAILED',
        description: 'UnsupportedImageError: no operating system',
        completedAt: null,
        severityCounts: {},
        findings: [],
      }),
    );

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(
      await screen.findByText('UnsupportedImageError: no operating system'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Vulnerabilities')).not.toBeInTheDocument();
  });

  it('should explain the limit of one scan in 24 hours', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      scanRoutes(null, {
        [`POST ${SCAN_API_PATH}`]: {
          status: 400,
          body: errorBody('LimitExceededException', 'The operation did not succeed'),
        },
      }),
    );
    renderApp(PAGE_PATH);
    await screen.findByText('This image has not been scanned.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Scan' }));

    // Assert
    expect(
      await screen.findByText(/^v1 was already scanned in the last 24 hours/),
    ).toBeInTheDocument();
  });

  it('should show the not found state for a missing image', async () => {
    // Arrange
    mockApi({ [repositoryApiUrl('web')]: { body: { repository } } });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Image not found')).toBeInTheDocument();
  });
});
