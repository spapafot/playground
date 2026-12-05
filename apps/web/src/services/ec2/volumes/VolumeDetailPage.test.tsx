import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { VOLUME_ID, volume } from './ebs-test-data';
import { modifyVolumePath } from './volumes-routes';

const VOLUME_PATH = `/api/ec2/volumes/${VOLUME_ID}`;

describe('VolumeDetailPage', () => {
  it('should show the volume and the progress of its modification', async () => {
    // Arrange
    mockApi({
      [VOLUME_PATH]: { body: { volume: volume() } },
      [`${VOLUME_PATH}/modifications`]: {
        body: {
          modifications: [
            {
              volumeId: VOLUME_ID,
              state: 'completed',
              statusMessage: null,
              progress: 100,
              startTime: '2026-11-15T10:00:00.000Z',
              endTime: '2026-11-15T10:00:01.000Z',
              originalVolumeType: 'gp3',
              targetVolumeType: 'gp3',
              originalSizeGiB: 10,
              targetSizeGiB: 20,
              originalIops: 3000,
              targetIops: 3000,
              originalThroughput: 125,
              targetThroughput: 125,
            },
          ],
        },
      },
    });

    // Act
    renderApp(ec2Paths.volume(VOLUME_ID));

    // Assert
    expect(await screen.findByRole('heading', { name: `${VOLUME_ID} (data)` })).toBeInTheDocument();
    expect(screen.getByText('Volume modification')).toBeInTheDocument();
    expect(screen.getByText('gp3, 10 GiB, 3000 IOPS, 125 MiB/s')).toBeInTheDocument();
    expect(screen.getByText('gp3, 20 GiB, 3000 IOPS, 125 MiB/s')).toBeInTheDocument();
  });

  it('should say when the volume does not exist', async () => {
    // Arrange
    mockApi({
      [VOLUME_PATH]: {
        status: 404,
        body: { error: { code: 'InvalidVolume.NotFound', message: 'missing' } },
      },
      [`${VOLUME_PATH}/modifications`]: { body: { modifications: [] } },
    });

    // Act
    renderApp(ec2Paths.volume(VOLUME_ID));

    // Assert
    expect(await screen.findByText('Volume not found')).toBeInTheDocument();
  });
});

describe('ModifyVolumePage', () => {
  it('should send only the values that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [VOLUME_PATH]: { body: { volume: volume() } },
      [`PATCH ${VOLUME_PATH}`]: { body: { modification: null } },
      [`${VOLUME_PATH}/modifications`]: { body: { modifications: [] } },
    });
    renderApp(modifyVolumePath(VOLUME_ID));
    const size = await screen.findByRole('spinbutton', { name: 'Size (GiB)' });
    expect(screen.getByRole('button', { name: 'Modify' })).toBeDisabled();

    // Act
    fireEvent.change(size, { target: { value: '30' } });
    await user.click(screen.getByRole('button', { name: 'Modify' }));

    // Assert
    expect(await screen.findByText(`Successfully modified volume ${VOLUME_ID}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', VOLUME_PATH)).toEqual([{ sizeGiB: 30 }]);
  });

  it('should refuse to shrink the volume', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [VOLUME_PATH]: { body: { volume: volume() } } });
    renderApp(modifyVolumePath(VOLUME_ID));
    const size = await screen.findByRole('spinbutton', { name: 'Size (GiB)' });

    // Act
    fireEvent.change(size, { target: { value: '10' } });
    await user.click(screen.getByRole('button', { name: 'Modify' }));

    // Assert
    expect(
      screen.getByText('The new size must be at least the current size of 20 GiB.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', VOLUME_PATH)).toEqual([]);
  });
});
