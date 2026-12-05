import { DescribeImagesCommand, EC2Client } from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createImagesRoutes } from './routes.js';

const IMAGE_ID = 'ami-0000000000000004c';

const ec2Mock = mockClient(EC2Client);
const routes = createImagesRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 images routes', () => {
  it('should list the own images by default', async () => {
    // Arrange
    ec2Mock.on(DescribeImagesCommand).resolves({ Images: [] });

    // Act
    const response = await callRoutes(routes, '/');

    // Assert
    expect(response.body).toEqual({ images: [] });
    expect(ec2Mock.commandCalls(DescribeImagesCommand)[0]?.args[0].input.Owners).toEqual(['self']);
  });

  it('should list the public images with the fields the catalog uses', async () => {
    // Arrange
    ec2Mock.on(DescribeImagesCommand).resolves({
      Images: [
        {
          ImageId: IMAGE_ID,
          Name: 'al2023-ami-2023.8.20251104.0-kernel-6.18-x86_64',
          Description: 'Amazon Linux 2023 AMI 2023.8.20251104.0 x86_64 HVM kernel-6.18',
          ImageOwnerAlias: 'amazon',
          Public: true,
          State: 'available',
          Architecture: 'x86_64',
          PlatformDetails: 'Linux/UNIX',
          RootDeviceName: '/dev/xvda',
          RootDeviceType: 'ebs',
          VirtualizationType: 'hvm',
          BootMode: 'uefi-preferred',
          EnaSupport: true,
          FreeTierEligible: true,
          BlockDeviceMappings: [
            {
              DeviceName: '/dev/xvda',
              Ebs: {
                SnapshotId: 'snap-0000000000000004d',
                VolumeSize: 8,
                VolumeType: 'gp3',
                DeleteOnTermination: true,
                Encrypted: false,
              },
            },
          ],
          Tags: [],
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, '/?scope=public');

    // Assert
    const { images } = response.body as { images: Array<Record<string, unknown>> };
    expect(images[0]).toMatchObject({
      imageId: IMAGE_ID,
      ownerAlias: 'amazon',
      public: true,
      architecture: 'x86_64',
      bootMode: 'uefi-preferred',
      enaSupport: true,
      freeTierEligible: true,
      platform: null,
      nameTag: null,
      blockDevices: [
        {
          deviceName: '/dev/xvda',
          snapshotId: 'snap-0000000000000004d',
          volumeSizeGiB: 8,
          volumeType: 'gp3',
          deleteOnTermination: true,
          encrypted: false,
          virtualName: null,
        },
      ],
    });
    expect(ec2Mock.commandCalls(DescribeImagesCommand)[0]?.args[0].input.Filters).toEqual([
      { Name: 'is-public', Values: ['true'] },
    ]);
  });

  it('should answer 404 for an unknown AMI', async () => {
    // Arrange
    ec2Mock.on(DescribeImagesCommand).rejects(
      Object.assign(new Error('The image id does not exist'), {
        name: 'InvalidAMIID.NotFound',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, `/${IMAGE_ID}`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should reject a scope it does not know', async () => {
    // Act
    const response = await callRoutes(routes, '/?scope=marketplace');

    // Assert
    expect(response.status).toBe(400);
  });
});
