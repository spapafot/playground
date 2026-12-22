import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import type { SnapshotSummary } from '../snapshots/snapshots-types';
import { SNAPSHOT_ID, VOLUME_ID, dataProtection, snapshot, volume } from './ebs-test-data';

const ZONES = {
  availabilityZones: [
    {
      zoneName: 'us-east-1a',
      zoneId: 'use1-az1',
      zoneType: 'availability-zone',
      state: 'available',
      regionName: 'us-east-1',
    },
    {
      zoneName: 'us-east-1b',
      zoneId: 'use1-az2',
      zoneType: 'availability-zone',
      state: 'available',
      regionName: 'us-east-1',
    },
  ],
};

function mockCreateVolumeApi(encryptedByDefault = false, snapshots: SnapshotSummary[] = []) {
  return mockApi({
    '/api/ec2/network/availability-zones': { body: ZONES },
    '/api/ec2/settings/data-protection': {
      body: { dataProtection: dataProtection({ ebsEncryptionByDefault: encryptedByDefault }) },
    },
    'POST /api/ec2/volumes': { status: 201, body: { volume: volume({ state: 'creating' }) } },
    '/api/ec2/volumes': { body: { volumes: [] } },
    '/api/ec2/snapshots?scope=self': { body: { snapshots } },
  });
}

describe('CreateVolumePage', () => {
  it('should create a gp3 volume with the captured defaults in the first zone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateVolumeApi();
    renderApp(ec2Paths.createVolume);
    expect(await screen.findByText('Min: 3000 IOPS, Max: 80000 IOPS.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('us-east-1a')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    fireEvent.change(screen.getByPlaceholderText('Enter key'), { target: { value: 'Name' } });
    fireEvent.change(screen.getByPlaceholderText('Enter value'), { target: { value: 'data' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create volume' }));

    // Assert
    expect(await screen.findByText(`Successfully created volume ${VOLUME_ID}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/volumes')).toEqual([
      {
        volumeType: 'gp3',
        sizeGiB: 100,
        iops: 3000,
        throughput: 125,
        availabilityZone: 'us-east-1a',
        encrypted: false,
        tags: [{ key: 'Name', value: 'data' }],
      },
    ]);
  });

  it('should offer Multi-Attach for io2 and leave throughput out', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateVolumeApi();
    renderApp(ec2Paths.createVolume);
    await screen.findByText('Min: 3000 IOPS, Max: 80000 IOPS.');
    await waitFor(() => expect(screen.getByText('us-east-1a')).toBeInTheDocument());

    // Act
    await user.click(screen.getByRole('button', { name: /^Volume type/ }));
    await user.click(screen.getByRole('option', { name: 'Provisioned IOPS SSD (io2)' }));
    await user.click(screen.getByRole('checkbox', { name: /Enable Multi-Attach/ }));
    await user.click(screen.getByRole('button', { name: 'Create volume' }));

    // Assert
    expect(screen.getByText('Min: 100 IOPS, Max: 256000 IOPS.')).toBeInTheDocument();
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/volumes')).toEqual([
        expect.objectContaining({
          volumeType: 'io2',
          iops: 3000,
          multiAttachEnabled: true,
        }),
      ]),
    );
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/volumes')[0]).not.toHaveProperty(
      'throughput',
    );
  });

  it('should check and lock encryption when the account encrypts by default', async () => {
    // Arrange
    mockCreateVolumeApi(true);

    // Act
    renderApp(ec2Paths.createVolume);

    // Assert
    const checkbox = await screen.findByRole('checkbox', { name: /Encrypt this volume/ });
    await waitFor(() => expect(checkbox).toBeChecked());
    expect(checkbox).toBeDisabled();
  });

  it('should refuse a size outside the limits of the type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateVolumeApi();
    renderApp(ec2Paths.createVolume);
    const size = await screen.findByRole('spinbutton', { name: 'Size (GiB)' });

    // Act
    fireEvent.change(size, { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: 'Create volume' }));

    // Assert
    expect(await screen.findByText('Enter a size from 1 to 65536 GiB.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/volumes')).toEqual([]);
  });

  describe('from a snapshot', () => {
    const smallSnapshot = snapshot({ volumeSizeGiB: 8, encrypted: true });

    it('should start from the size of the chosen snapshot and encrypt as it does', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateVolumeApi(false, [smallSnapshot]);
      renderApp(ec2Paths.createVolume);
      await waitFor(() => expect(screen.getByText('us-east-1a')).toBeInTheDocument());

      // Act
      await user.click(screen.getByRole('button', { name: /^Snapshot ID/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(SNAPSHOT_ID) }));
      await user.click(screen.getByRole('button', { name: 'Create volume' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/volumes')).toEqual([
          expect.objectContaining({ snapshotId: SNAPSHOT_ID, sizeGiB: 8, encrypted: true }),
        ]),
      );
      expect(screen.queryByText(/must be at least/)).not.toBeInTheDocument();
    });

    it('should preselect the snapshot of the address and refuse a smaller size', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateVolumeApi(false, [smallSnapshot]);
      renderApp(`${ec2Paths.createVolume}?snapshotId=${SNAPSHOT_ID}`);
      expect(await screen.findByRole('button', { name: new RegExp(SNAPSHOT_ID) })).toBeVisible();
      const size = screen.getByRole('spinbutton', { name: 'Size (GiB)' });

      // Act
      await user.clear(size);
      await user.type(size, '4');
      await user.click(screen.getByRole('button', { name: 'Create volume' }));

      // Assert
      expect(
        await screen.findByText('The size must be at least the snapshot size of 8 GiB.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/volumes')).toEqual([]);
    });

    it('should not offer an archived snapshot', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCreateVolumeApi(false, [snapshot({ storageTier: 'archive' })]);

      // Act
      renderApp(`${ec2Paths.createVolume}?snapshotId=${SNAPSHOT_ID}`);

      // Assert
      expect(
        await screen.findByText(/You have no completed snapshot .* in the standard tier/),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^Snapshot ID/ }));
      expect(screen.getAllByRole('option')).toHaveLength(1);
    });
  });
});
