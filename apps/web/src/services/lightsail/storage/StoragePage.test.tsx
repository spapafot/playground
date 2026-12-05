import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes, testDisk } from '../lightsail-test-data';
import {
  BUCKET_BUNDLES_API,
  BUCKETS_API,
  DISKS_API,
  testBucket,
  testBucketBundles,
} from './storage-test-data';

const PAGE = '/lightsail/storage';
const FILTER = 'Filter by name, location, tag, or type';

function mockStorage(buckets: unknown[], disks: unknown[]) {
  return mockApi({
    ...catalogRoutes,
    [BUCKET_BUNDLES_API]: { body: { bundles: testBucketBundles } },
    [BUCKETS_API]: { body: { buckets } },
    [DISKS_API]: { body: { disks } },
  });
}

describe('StoragePage', () => {
  it('should show the captured landing without buckets and disks', async () => {
    // Arrange
    mockStorage([], []);

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Store your data' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Storage resources allow you to increase the amount of data storage available to your Amazon Lightsail resources.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create bucket' })).toHaveAttribute(
      'href',
      '/lightsail/storage/buckets/create',
    );
    expect(screen.getByRole('link', { name: 'Create disk' })).toHaveAttribute(
      'href',
      '/lightsail/storage/disks/create',
    );
    expect(screen.getByRole('searchbox', { name: FILTER })).toBeInTheDocument();
  });

  it('should list buckets and disks with their plan, size, location and attachment', async () => {
    // Arrange
    mockStorage(
      [testBucket({ accessRules: { getObject: 'public', allowPublicOverrides: false } })],
      [testDisk({ state: 'in-use', isAttached: true, attachedTo: 'lc-ls-web-1', sizeInGb: 32 })],
    );

    // Act
    renderApp(PAGE);

    // Assert
    const buckets = await screen.findByRole('table', { name: 'Buckets' });
    expect(within(buckets).getByRole('link', { name: 'lc-ls-st-bucket' })).toHaveAttribute(
      'href',
      '/lightsail/storage/buckets/lc-ls-st-bucket',
    );
    expect(
      await within(buckets).findByText('5 GB storage, 25 GB transfer ($1 USD per month)'),
    ).toBeInTheDocument();
    expect(within(buckets).getByText('Virginia (us-east-1)')).toBeInTheDocument();
    expect(within(buckets).getByText('Public (read-only)')).toBeInTheDocument();
    expect(within(buckets).getByText('OK')).toBeInTheDocument();
    const disks = screen.getByRole('table', { name: 'Disks' });
    expect(within(disks).getByRole('link', { name: 'lc-ls-disk-1' })).toBeInTheDocument();
    expect(within(disks).getByText('32 GB')).toBeInTheDocument();
    expect(within(disks).getByText('Virginia, Zone A (us-east-1a)')).toBeInTheDocument();
    expect(within(disks).getByRole('link', { name: 'lc-ls-web-1' })).toHaveAttribute(
      'href',
      '/lightsail/instances/lc-ls-web-1',
    );
    expect(within(disks).getByText('In-use')).toBeInTheDocument();
  });

  it('should filter both lists by type and tag', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStorage(
      [testBucket(), testBucket({ name: 'lc-ls-st-logs', tags: [{ key: 'team', value: 'ops' }] })],
      [testDisk()],
    );
    renderApp(PAGE);
    await screen.findByRole('link', { name: 'lc-ls-st-logs' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: FILTER }), 'team: ops');

    // Assert
    expect(screen.getByRole('link', { name: 'lc-ls-st-logs' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'lc-ls-st-bucket' })).toBeNull();
    expect(screen.getByText('No disk matches the filter.')).toBeInTheDocument();
    expect(screen.getAllByText('1 match').length).toBeGreaterThan(0);

    // Act
    await user.clear(screen.getByRole('searchbox', { name: FILTER }));
    await user.type(screen.getByRole('searchbox', { name: FILTER }), 'disk');

    // Assert
    expect(screen.getByRole('link', { name: 'lc-ls-disk-1' })).toBeInTheDocument();
    expect(screen.getByText('No bucket matches the filter.')).toBeInTheDocument();
  });

  it('should show an empty buckets table next to the disks', async () => {
    // Arrange
    mockStorage([], [testDisk()]);

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('No buckets')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'lc-ls-disk-1' })).toBeInTheDocument();
  });

  it('should show the error with Retry when the buckets fail to load', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [BUCKETS_API]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Emulator down') },
      [DISKS_API]: { body: { disks: [] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Failed to load buckets')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
