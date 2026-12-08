import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  createInstanceDetail,
  INSTANCE_ID,
  instancesApiUrls,
} from '../instances/instances-test-data';

const IMAGE_ID = 'ami-0000001003a3afb20';
const ROOT_VOLUME_ID = 'vol-00000000000000156';

function mockCreateImageApi() {
  return mockApi({
    [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
    [`${instancesApiUrls.detail(INSTANCE_ID)}/block-devices`]: {
      body: {
        blockDevices: [
          {
            deviceName: '/dev/xvda',
            volumeId: ROOT_VOLUME_ID,
            attachmentStatus: 'attached',
            attachTime: '2026-12-08T10:00:00.000Z',
            deleteOnTermination: true,
            sizeGiB: 8,
            volumeState: 'in-use',
            volumeType: 'gp3',
            encrypted: false,
            kmsKeyId: null,
          },
        ],
      },
    },
    'POST /api/ec2/images': { status: 201, body: { imageId: IMAGE_ID } },
  });
}

describe('CreateImagePage', () => {
  it('should create an image without a reboot, with tags, and return to the instance', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateImageApi();
    renderApp(ec2Paths.createImage(INSTANCE_ID));
    expect(await screen.findByText(ROOT_VOLUME_ID)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Image name' }), {
      target: { value: 'web-image (v1)' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /Image description/ }), {
      target: { value: 'Web server' },
    });

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Reboot instance/ }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    fireEvent.change(screen.getByPlaceholderText('Enter key'), { target: { value: 'team' } });
    fireEvent.change(screen.getByPlaceholderText('Enter value'), { target: { value: 'web' } });
    await user.click(screen.getByRole('button', { name: 'Create image' }));

    // Assert
    expect(
      await screen.findByText(new RegExp(`Currently creating AMI ${IMAGE_ID} from instance`)),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/images')).toEqual([
      {
        instanceId: INSTANCE_ID,
        name: 'web-image (v1)',
        description: 'Web server',
        noReboot: true,
        tags: [{ key: 'team', value: 'web' }],
      },
    ]);
    await waitFor(() => expect(document.title).toBe('Instance details | EC2 | us-east-1'));
  });

  it('should reboot by default and ask for a name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateImageApi();
    renderApp(ec2Paths.createImage(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: 'Create image' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create image' }));

    // Assert
    expect(screen.getByRole('checkbox', { name: /Reboot instance/ })).toBeChecked();
    expect(screen.getByText('Enter a name for the AMI.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/images')).toEqual([]);
  });
});
