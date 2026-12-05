import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes, testDisk } from '../lightsail-test-data';
import {
  BUCKET_BUNDLES_API,
  BUCKETS_API,
  DISKS_API,
  diskSnapshotApi,
  testBucketBundles,
  testDiskSnapshot,
} from './storage-test-data';

const PAGE = '/lightsail/storage/disks/create';
const SNAPSHOT = 'lc-ls-disk-1-snap';

function mockCreateForm(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [DISKS_API]: { body: { disks: [testDisk({ name: 'Disk-1' })] } },
    [`POST ${DISKS_API}`]: {
      status: 201,
      body: { disk: testDisk({ name: 'Disk-2', state: 'pending' }) },
    },
    // The Storage page the form returns to
    [BUCKETS_API]: { body: { buckets: [] } },
    [BUCKET_BUNDLES_API]: { body: { bundles: testBucketBundles } },
    ...extra,
  });
}

async function openForm(path = PAGE) {
  renderApp(path);
  await screen.findByRole('heading', { level: 1, name: 'Create an additional storage disk' });
  await screen.findByText('You are creating this disk in Virginia, Zone A (us-east-1a)');
}

describe('CreateDiskPage', () => {
  it('should start on 8 GB with the next free name and the estimated cost', async () => {
    // Arrange
    mockCreateForm();

    // Act
    await openForm();

    // Assert
    expect(
      screen.getByText('Block storage costs 0.10 USD per allocated GB per month.'),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /^8 GB/ })).toBeChecked();
    expect(screen.getByText('25.60 USD')).toBeInTheDocument();
    expect(screen.getByText('Variable Pricing')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Disk name' })).toHaveValue('Disk-2'),
    );
    expect(
      screen.getByText('Your estimated cost for this 8 GB disk will be 0.80 USD per month.'),
    ).toBeInTheDocument();
  });

  it('should create a disk of a custom size in another zone with a tag', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    await user.click(
      screen.getByRole('button', { name: 'Change AWS Region and Availability Zone' }),
    );
    await user.click(await screen.findByRole('radio', { name: /Zone C/ }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await user.click(screen.getByRole('radio', { name: /^Custom/ }));
    await user.type(screen.getByRole('spinbutton', { name: 'Custom size (GB)' }), '100');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create disk' }));

    // Assert
    expect(await screen.findByText('Created the disk Disk-2.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DISKS_API)).toEqual([
      {
        diskName: 'Disk-2',
        availabilityZone: 'us-east-1c',
        sizeInGb: 100,
        tags: [{ key: 'team' }],
      },
    ]);
  });

  it.each([
    ['a custom size below 8 GB', '4'],
    ['a custom size above 16,384 GB', '20000'],
  ])('should refuse %s', async (_case, size) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    await user.click(screen.getByRole('radio', { name: /^Custom/ }));
    await user.type(screen.getByRole('spinbutton', { name: 'Custom size (GB)' }), size);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create disk' }));

    // Assert
    expect(
      await screen.findByText('Enter a whole number of GB from 8 to 16,384.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DISKS_API)).toHaveLength(0);
  });

  it('should refuse a name another disk uses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    const nameInput = screen.getByRole('textbox', { name: 'Disk name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'disk-1');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create disk' }));

    // Assert
    expect(await screen.findByText('A disk named disk-1 already exists.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DISKS_API)).toHaveLength(0);
  });

  describe('from a snapshot', () => {
    it('should start at the snapshot size, disable smaller sizes and send the snapshot', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateForm({
        [diskSnapshotApi(SNAPSHOT)]: { body: { snapshot: testDiskSnapshot() } },
      });
      await openForm(`${PAGE}?snapshot=${SNAPSHOT}`);
      expect(screen.getByRole('heading', { name: 'Disk snapshot' })).toBeInTheDocument();
      expect(screen.getByText('lc-ls-disk-1')).toBeInTheDocument();

      // Assert
      expect(screen.getByRole('radio', { name: /^8 GB/ })).toBeDisabled();
      expect(screen.getByRole('radio', { name: /^32 GB/ })).toBeChecked();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create disk' }));

      // Assert
      await screen.findByText('Created the disk Disk-2.');
      expect(getRequestBodies(fetchMock, 'POST', DISKS_API)).toEqual([
        {
          diskName: 'Disk-2',
          availabilityZone: 'us-east-1a',
          sizeInGb: 32,
          diskSnapshotName: SNAPSHOT,
          tags: [],
        },
      ]);
    });

    it('should hold the create while the snapshot is pending', async () => {
      // Arrange
      mockCreateForm({
        [diskSnapshotApi(SNAPSHOT)]: {
          body: { snapshot: testDiskSnapshot({ state: 'pending', progress: '0%' }) },
        },
      });

      // Act
      await openForm(`${PAGE}?snapshot=${SNAPSHOT}`);

      // Assert
      expect(
        screen.getByText(
          'The snapshot is still being created. You can create the disk once it is completed.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create disk' })).toBeDisabled();
    });

    it('should show the not-found state for a missing snapshot', async () => {
      // Arrange
      mockCreateForm({
        [diskSnapshotApi(SNAPSHOT)]: {
          status: 404,
          body: errorBody('NotFoundException', 'missing'),
        },
      });

      // Act
      renderApp(`${PAGE}?snapshot=${SNAPSHOT}`);

      // Assert
      expect(await screen.findByText('Snapshot not found')).toBeInTheDocument();
    });
  });
});
