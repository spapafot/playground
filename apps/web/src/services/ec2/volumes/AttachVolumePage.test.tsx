import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { INSTANCE_ID, VOLUME_ID, instanceOption, volume } from './ebs-test-data';
import { attachVolumePath } from './volumes-routes';

const OTHER_ZONE_VOLUME_ID = 'vol-0000000000000000c';

describe('AttachVolumePage', () => {
  it('should build its path with the preselected volume and instance', () => {
    expect(attachVolumePath({ instanceId: INSTANCE_ID })).toBe(
      `/ec2/volumes/attach?instanceId=${INSTANCE_ID}`,
    );
    expect(attachVolumePath()).toBe('/ec2/volumes/attach');
  });

  it('should attach a volume of the instance zone as the next free device', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/ec2/volumes': {
        body: {
          volumes: [
            volume(),
            volume({ volumeId: OTHER_ZONE_VOLUME_ID, name: 'far', availabilityZone: 'us-east-1b' }),
          ],
        },
      },
      '/api/ec2/volumes/instance-options': {
        body: { instances: [instanceOption({ deviceNames: ['/dev/xvda', '/dev/sdf'] })] },
      },
      [`POST /api/ec2/volumes/${VOLUME_ID}/attach`]: { status: 204 },
      [`/api/ec2/volumes/${VOLUME_ID}`]: { body: { volume: volume() } },
      [`/api/ec2/volumes/${VOLUME_ID}/modifications`]: { body: { modifications: [] } },
    });
    renderApp(attachVolumePath({ instanceId: INSTANCE_ID }));
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Device name' })).toHaveValue('/dev/sdg'),
    );

    // Act
    await user.click(screen.getByRole('button', { name: /Volume ID/ }));
    expect(screen.queryByRole('option', { name: /far/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /vol-0000000000000000a \(data\)/ }));
    await user.click(screen.getByRole('button', { name: 'Attach volume' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully attached volume ${VOLUME_ID} to instance ${INSTANCE_ID}.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `/api/ec2/volumes/${VOLUME_ID}/attach`)).toEqual([
      { instanceId: INSTANCE_ID, device: '/dev/sdg' },
    ]);
  });

  it('should ask for a volume and an instance before attaching', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ec2/volumes': { body: { volumes: [] } },
      '/api/ec2/volumes/instance-options': { body: { instances: [] } },
    });
    renderApp(attachVolumePath());

    // Act
    await user.click(await screen.findByRole('button', { name: 'Attach volume' }));

    // Assert
    expect(screen.getByText('Choose a volume.')).toBeInTheDocument();
    expect(screen.getByText('Choose an instance.')).toBeInTheDocument();
  });
});
