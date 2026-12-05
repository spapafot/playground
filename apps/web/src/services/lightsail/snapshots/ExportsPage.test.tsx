import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import { formatSnapshotSize, formatSourceType, groupBySource } from './snapshots-format';
import { EXPORTS_API, testExportRecord } from './snapshots-test-data';

describe('ExportsPage', () => {
  it('should show the captured header and no current tasks', async () => {
    // Arrange
    mockApi({ ...catalogRoutes, [EXPORTS_API]: { body: { exportRecords: [] } } });

    // Act
    renderApp('/lightsail/exports');

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Exports' })).toBeVisible();
    expect(
      screen.getByText(
        /Export Lightsail instance and disk snapshots to Amazon Elastic Compute Cloud/,
      ),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Current tasks' })).toBeVisible();
    expect(await screen.findByText('There are no tasks currently in progress.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'View snapshots' })).toHaveAttribute(
      'href',
      '/lightsail/snapshots',
    );
    expect(await screen.findByText('No exports')).toBeVisible();
  });

  it('should list running tasks and completed exports with their EC2 resource', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [EXPORTS_API]: {
        body: {
          exportRecords: [
            testExportRecord({
              name: 'ExportSnapshot-running',
              state: 'Started',
              sourceType: 'InstanceSnapshot',
              sourceName: 'lc-ls-snap',
              fromResourceName: 'lc-ls-web-1',
              destinationId: null,
            }),
            testExportRecord(),
          ],
        },
      },
    });

    // Act
    renderApp('/lightsail/exports');

    // Assert
    const running = await screen.findByRole('table', { name: 'Current tasks' });
    expect(within(running).getByText('lc-ls-snap')).toBeVisible();
    expect(within(running).getByText('Instance snapshot')).toBeVisible();
    expect(within(running).getByText('Started')).toBeVisible();
    const completed = screen.getByRole('table', { name: 'Completed exports' });
    expect(within(completed).getByText('lc-ls-disk-1-snap')).toBeVisible();
    expect(within(completed).getByText('vol-398db8d4e19fce643')).toBeVisible();
    expect(within(completed).getByText('Succeeded')).toBeVisible();
  });
});

describe('snapshots format', () => {
  it('should group snapshots by source, newest first', () => {
    const groups = groupBySource([
      {
        kind: 'disk',
        name: 'old',
        state: 'completed',
        sizeInGb: 8,
        createdAt: '2026-11-21T10:00:00.000Z',
        sourceName: 'disk-a',
        sourceHref: null,
        location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
        tags: [],
      },
      {
        kind: 'disk',
        name: 'new',
        state: 'completed',
        sizeInGb: 8,
        createdAt: '2026-11-21T11:00:00.000Z',
        sourceName: 'disk-a',
        sourceHref: null,
        location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
        tags: [],
      },
    ]);

    expect(groups.map((group) => group.snapshots.map((row) => row.name))).toEqual([['new', 'old']]);
    expect(formatSnapshotSize(null)).toBe('-');
    expect(formatSourceType('DiskSnapshot')).toBe('Disk snapshot');
  });
});
