import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { clusterApiUrl, clusterDetail } from './clusters-test-data';

const UPDATE_PATH = '/ecs/clusters/dev/update';

function updateRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  const cluster = clusterDetail('dev', {
    containerInsights: 'enabled',
    executeCommand: {
      kmsKeyId: null,
      logging: 'OVERRIDE',
      cloudWatchLogGroupName: '/ecs/exec',
      s3BucketName: null,
      s3KeyPrefix: null,
    },
    tags: { team: 'web' },
  });
  return {
    '/api/kms/keys?manager=customer': { body: { keys: [] } },
    [clusterApiUrl('dev')]: { body: { cluster } },
    [`PATCH ${clusterApiUrl('dev')}`]: { body: { cluster } },
    [clusterApiUrl('dev', '/services')]: { body: { services: [] } },
    ...extra,
  };
}

describe('UpdateClusterPage', () => {
  it('should prefill the stored monitoring settings', async () => {
    // Arrange
    mockApi(updateRoutes());

    // Act
    renderApp(UPDATE_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Update cluster' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Container Insights$/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Override/ })).toBeChecked();
    expect(screen.getByDisplayValue('/ecs/exec')).toBeInTheDocument();
  });

  it('should send the settings and leave the tags alone when they did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(updateRoutes());
    renderApp(UPDATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /^Turned off/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Cluster dev has been updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', clusterApiUrl('dev'))).toEqual([
      {
        containerInsights: 'disabled',
        executeCommand: {
          kmsKeyId: null,
          logging: 'OVERRIDE',
          cloudWatchLogGroupName: '/ecs/exec',
          s3BucketName: null,
          s3KeyPrefix: null,
        },
        managedStorage: null,
        defaultNamespace: null,
      },
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', clusterApiUrl('dev', '/tags'))).toHaveLength(0);
    expect(await screen.findByRole('heading', { level: 1, name: 'dev' })).toBeInTheDocument();
  });

  it('should save changed tags after the settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      updateRoutes({ [`PUT ${clusterApiUrl('dev', '/tags')}`]: { status: 204 } }),
    );
    renderApp(UPDATE_PATH);
    await user.click(await screen.findByRole('button', { name: /^Tags/ }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Cluster dev has been updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', clusterApiUrl('dev', '/tags'))).toEqual([
      { tags: {} },
    ]);
  });

  it('should show the error and stay on the form when the update fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      updateRoutes({
        [`PATCH ${clusterApiUrl('dev')}`]: {
          status: 409,
          body: errorBody('CONFLICT', 'The cluster is being updated.'),
        },
      }),
    );
    renderApp(UPDATE_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Update cluster' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(/The cluster is being updated\./)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Update cluster' })).toBeInTheDocument();
  });
});
