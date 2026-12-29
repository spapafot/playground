import {
  CopyImageCommand,
  CreateImageCommand,
  DeregisterImageCommand,
  DescribeImageAttributeCommand,
  DescribeImagesCommand,
  DisableImageCommand,
  DisableImageDeprecationCommand,
  EC2Client,
  EnableImageCommand,
  EnableImageDeprecationCommand,
  ModifyImageAttributeCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createImagesRoutes } from './routes.js';

const IMAGE_ID = 'ami-0000000000000004c';
const COPY_ID = 'ami-0000000000000004e';
const INSTANCE_ID = 'i-00000000000000015';
const SNAPSHOT_ID = 'snap-0000000000000004d';
const ORGANIZATION_ARN = 'arn:aws:organizations::111122223333:organization/o-abcdefghij';
const ORGANIZATIONAL_UNIT_ARN =
  'arn:aws:organizations::111122223333:ou/o-abcdefghij/ou-abcd-12345678';
const SHARED_ACCOUNT = '111122223333';
const OTHER_ACCOUNT = '444455556666';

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

  it.each([
    ['private', { Filters: [{ Name: 'is-public', Values: ['false'] }] }],
    [
      'disabled',
      {
        Owners: ['self'],
        IncludeDisabled: true,
        Filters: [{ Name: 'state', Values: ['disabled'] }],
      },
    ],
  ])('should list the %s images', async (scope, input) => {
    // Arrange
    ec2Mock.on(DescribeImagesCommand).resolves({ Images: [] });

    // Act
    const response = await callRoutes(routes, `/?scope=${scope}`);

    // Assert
    expect(response.status).toBe(200);
    expect(ec2Mock.commandCalls(DescribeImagesCommand)[0]?.args[0].input).toMatchObject(input);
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

  describe('creating an image', () => {
    it('should create the image with the tags on the image and its snapshots', async () => {
      // Arrange
      ec2Mock.on(CreateImageCommand).resolves({ ImageId: IMAGE_ID });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        instanceId: INSTANCE_ID,
        name: 'lc-ec2-ebs-image (v1)',
        description: 'Web server',
        noReboot: true,
        tags: [{ key: 'team', value: 'web' }],
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { imageId: IMAGE_ID } });
      expect(ec2Mock.commandCalls(CreateImageCommand)[0]?.args[0].input).toEqual({
        InstanceId: INSTANCE_ID,
        Name: 'lc-ec2-ebs-image (v1)',
        Description: 'Web server',
        NoReboot: true,
        TagSpecifications: [
          { ResourceType: 'image', Tags: [{ Key: 'team', Value: 'web' }] },
          { ResourceType: 'snapshot', Tags: [{ Key: 'team', Value: 'web' }] },
        ],
      });
    });

    it('should reboot by default and send no tag specifications without tags', async () => {
      // Arrange
      ec2Mock.on(CreateImageCommand).resolves({ ImageId: IMAGE_ID });

      // Act
      await callRoutes(routes, '/', 'POST', { instanceId: INSTANCE_ID, name: 'web-image' });

      // Assert
      const input = ec2Mock.commandCalls(CreateImageCommand)[0]?.args[0].input;
      expect(input?.NoReboot).toBe(false);
      expect(input?.TagSpecifications).toBeUndefined();
    });

    it.each([
      ['too short', 'ab'],
      ['with characters EC2 refuses', 'web#image'],
      ['too long', 'x'.repeat(129)],
    ])('should reject a name that is %s', async (_case, name) => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', { instanceId: INSTANCE_ID, name });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(CreateImageCommand)).toHaveLength(0);
    });

    it('should answer 409 when the name is taken', async () => {
      // Arrange
      ec2Mock.on(CreateImageCommand).rejects(
        Object.assign(new Error('AMI name web-image is already in use'), {
          name: 'InvalidAMIName.Duplicate',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        instanceId: INSTANCE_ID,
        name: 'web-image',
      });

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('copying an image', () => {
    it('should copy in the client Region with the chosen tags and options', async () => {
      // Arrange
      ec2Mock.on(CopyImageCommand).resolves({ ImageId: COPY_ID });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/copy`, 'POST', {
        name: 'web-image-copy',
        description: 'Copy',
        copyTags: true,
        encrypted: false,
        tags: [{ key: 'Name', value: 'copy' }],
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { imageId: COPY_ID } });
      expect(ec2Mock.commandCalls(CopyImageCommand)[0]?.args[0].input).toEqual({
        SourceImageId: IMAGE_ID,
        SourceRegion: 'us-east-1',
        Name: 'web-image-copy',
        Description: 'Copy',
        CopyImageTags: true,
        Encrypted: undefined,
        TagSpecifications: [
          { ResourceType: 'image', Tags: [{ Key: 'Name', Value: 'copy' }] },
          { ResourceType: 'snapshot', Tags: [{ Key: 'Name', Value: 'copy' }] },
        ],
      });
    });

    it('should ask for an encrypted copy when chosen', async () => {
      // Arrange
      ec2Mock.on(CopyImageCommand).resolves({ ImageId: COPY_ID });

      // Act
      await callRoutes(routes, `/${IMAGE_ID}/copy`, 'POST', {
        name: 'web-image-copy',
        encrypted: true,
      });

      // Assert
      expect(ec2Mock.commandCalls(CopyImageCommand)[0]?.args[0].input.Encrypted).toBe(true);
    });
  });

  describe('deregistering an image', () => {
    it('should keep the snapshots unless asked', async () => {
      // Arrange
      ec2Mock.on(DeregisterImageCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 200, body: { deletedSnapshots: [] } });
      expect(ec2Mock.commandCalls(DeregisterImageCommand)[0]?.args[0].input).toEqual({
        ImageId: IMAGE_ID,
        DeleteAssociatedSnapshots: undefined,
      });
    });

    it('should delete the snapshots in the same call and answer their results', async () => {
      // Arrange
      ec2Mock.on(DeregisterImageCommand).resolves({
        Return: true,
        DeleteSnapshotResults: [{ SnapshotId: SNAPSHOT_ID, ReturnCode: 'success' }],
      });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}?deleteSnapshots=true`, 'DELETE');

      // Assert
      expect(response.body).toEqual({
        deletedSnapshots: [{ snapshotId: SNAPSHOT_ID, returnCode: 'success' }],
      });
      expect(
        ec2Mock.commandCalls(DeregisterImageCommand)[0]?.args[0].input.DeleteAssociatedSnapshots,
      ).toBe(true);
    });

    it('should reject a snapshots flag that is not true or false', async () => {
      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}?deleteSnapshots=yes`, 'DELETE');

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('state', () => {
    it('should disable the image', async () => {
      // Arrange
      ec2Mock.on(DisableImageCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/state`, 'PUT', { enabled: false });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.calls().map((call) => call.args[0].input)).toEqual([{ ImageId: IMAGE_ID }]);
      expect(ec2Mock.commandCalls(DisableImageCommand)).toHaveLength(1);
    });

    it('should enable the image', async () => {
      // Arrange
      ec2Mock.on(EnableImageCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/state`, 'PUT', { enabled: true });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(EnableImageCommand)[0]?.args[0].input).toEqual({
        ImageId: IMAGE_ID,
      });
    });

    it('should refuse a state that is not a switch', async () => {
      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/state`, 'PUT', {
        enabled: 'disabled',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('deprecation', () => {
    it('should deprecate the image at the given time', async () => {
      // Arrange
      ec2Mock.on(EnableImageDeprecationCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/deprecation`, 'PUT', {
        deprecateAt: '2030-01-08T10:00:00Z',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(EnableImageDeprecationCommand)[0]?.args[0].input).toEqual({
        ImageId: IMAGE_ID,
        DeprecateAt: new Date('2030-01-08T10:00:00Z'),
      });
    });

    it('should take the deprecation back when the time is null', async () => {
      // Arrange
      ec2Mock.on(DisableImageDeprecationCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/deprecation`, 'PUT', {
        deprecateAt: null,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DisableImageDeprecationCommand)[0]?.args[0].input).toEqual({
        ImageId: IMAGE_ID,
      });
    });

    it('should refuse a time that is not an ISO date', async () => {
      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/deprecation`, 'PUT', {
        deprecateAt: 'tomorrow',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('launch permissions', () => {
    it('should read the public group, the shared accounts and the organizations', async () => {
      // Arrange
      ec2Mock.on(DescribeImageAttributeCommand).resolves({
        ImageId: IMAGE_ID,
        LaunchPermissions: [
          { Group: 'all' },
          { UserId: SHARED_ACCOUNT },
          { OrganizationArn: ORGANIZATION_ARN },
          { OrganizationalUnitArn: ORGANIZATIONAL_UNIT_ARN },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`);

      // Assert
      expect(response.body).toEqual({
        launchPermissions: {
          public: true,
          accountIds: [SHARED_ACCOUNT],
          organizationArns: [ORGANIZATION_ARN, ORGANIZATIONAL_UNIT_ARN],
        },
      });
      expect(ec2Mock.commandCalls(DescribeImageAttributeCommand)[0]?.args[0].input).toEqual({
        ImageId: IMAGE_ID,
        Attribute: 'launchPermission',
      });
    });

    it('should add and remove only what changed in one call', async () => {
      // Arrange
      ec2Mock.on(ModifyImageAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        loaded: { public: true, accountIds: [SHARED_ACCOUNT] },
        public: false,
        accountIds: [OTHER_ACCOUNT],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyImageAttributeCommand)[0]?.args[0].input).toEqual({
        ImageId: IMAGE_ID,
        LaunchPermission: {
          Add: [{ UserId: OTHER_ACCOUNT }],
          Remove: [{ UserId: SHARED_ACCOUNT }, { Group: 'all' }],
        },
      });
    });

    it('should make a private AMI public without touching its accounts', async () => {
      // Arrange
      ec2Mock.on(ModifyImageAttributeCommand).resolves({});

      // Act
      await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        loaded: { public: false, accountIds: [SHARED_ACCOUNT] },
        public: true,
        accountIds: [SHARED_ACCOUNT],
      });

      // Assert
      expect(
        ec2Mock.commandCalls(ModifyImageAttributeCommand)[0]?.args[0].input.LaunchPermission,
      ).toEqual({ Add: [{ Group: 'all' }], Remove: undefined });
    });

    it('should leave accounts alone that were added after the page loaded', async () => {
      // Arrange
      ec2Mock.on(ModifyImageAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        loaded: { public: false, accountIds: [SHARED_ACCOUNT] },
        public: false,
        accountIds: [OTHER_ACCOUNT],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyImageAttributeCommand)[0]?.args[0].input.LaunchPermission,
      ).toEqual({ Add: [{ UserId: OTHER_ACCOUNT }], Remove: [{ UserId: SHARED_ACCOUNT }] });
    });

    it('should not share the AMI again with an account that was removed elsewhere', async () => {
      // Arrange
      ec2Mock.on(DescribeImageAttributeCommand).resolves({ LaunchPermissions: [] });
      ec2Mock.on(ModifyImageAttributeCommand).resolves({});

      // Act
      await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        loaded: { public: false, accountIds: [SHARED_ACCOUNT] },
        public: false,
        accountIds: [SHARED_ACCOUNT, OTHER_ACCOUNT],
      });

      // Assert
      expect(
        ec2Mock.commandCalls(ModifyImageAttributeCommand)[0]?.args[0].input.LaunchPermission,
      ).toEqual({ Add: [{ UserId: OTHER_ACCOUNT }], Remove: undefined });
    });

    it('should refuse permissions without the ones that the page showed', async () => {
      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        public: false,
        accountIds: [],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });

    it('should send nothing when the permissions are unchanged', async () => {
      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        loaded: { public: false, accountIds: [SHARED_ACCOUNT] },
        public: false,
        accountIds: [SHARED_ACCOUNT],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyImageAttributeCommand)).toHaveLength(0);
    });

    it.each([
      ['an account ID that is not 12 digits', ['12345']],
      ['the same account twice', [SHARED_ACCOUNT, SHARED_ACCOUNT]],
    ])('should reject %s', async (_case, accountIds) => {
      // Act
      const response = await callRoutes(routes, `/${IMAGE_ID}/launch-permissions`, 'PUT', {
        loaded: { public: false, accountIds: [] },
        public: false,
        accountIds,
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });
});
