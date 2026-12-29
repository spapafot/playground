import {
  AssociateIamInstanceProfileCommand,
  DeleteVolumeCommand,
  DescribeAddressesCommand,
  DescribeIamInstanceProfileAssociationsCommand,
  DescribeImagesCommand,
  DescribeInstanceAttributeCommand,
  DescribeInstanceCreditSpecificationsCommand,
  DescribeInstanceStatusCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DescribeSecurityGroupRulesCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  DisassociateIamInstanceProfileCommand,
  EC2Client,
  EC2ServiceException,
  GetConsoleOutputCommand,
  type Instance,
  ModifyInstanceAttributeCommand,
  ModifyInstanceMetadataOptionsCommand,
  ModifyNetworkInterfaceAttributeCommand,
  MonitorInstancesCommand,
  ReplaceIamInstanceProfileAssociationCommand,
  StopInstancesCommand,
  TerminateInstancesCommand,
  UnmonitorInstancesCommand,
} from '@aws-sdk/client-ec2';
import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { IAMClient, ListInstanceProfilesCommand } from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createInstancesRoutes } from './routes.js';

const INSTANCE_ID = 'i-00000000000000015';
const OTHER_INSTANCE_ID = 'i-00000000000000016';
const ROOT_VOLUME_ID = 'vol-00000000000000156';
const DATA_VOLUME_ID = 'vol-00000000000000157';
const GROUP_ID = 'sg-0000000000000000d';
const PROFILE_ARN = 'arn:aws:iam::000000000000:instance-profile/lc-ec2-inst-profile';
const LAUNCH_TIME = new Date('2026-11-15T10:02:43.000Z');

const ec2Mock = mockClient(EC2Client);
const iamMock = mockClient(IAMClient);
const cloudWatchMock = mockClient(CloudWatchClient);
// No waiting in tests: terminate polls until the mocked state answers
const routes = createInstancesRoutes(createTestContext(), {
  pollIntervalMs: 0,
  waitTimeoutMs: 1000,
});

function instance(overrides: Partial<Instance> = {}): Instance {
  return {
    InstanceId: INSTANCE_ID,
    InstanceType: 't3.micro',
    ImageId: 'ami-0000000000000003c',
    State: { Code: 16, Name: 'running' },
    LaunchTime: LAUNCH_TIME,
    Placement: { AvailabilityZone: 'us-east-1a', AvailabilityZoneId: 'use1-az1', GroupName: '' },
    PublicDnsName: 'ec2-54-0-0-32.compute-1.amazonaws.com',
    PublicIpAddress: '54.0.0.32',
    PrivateIpAddress: '172.31.0.5',
    PrivateDnsName: 'ip-172-31-0-5.ec2.internal',
    Monitoring: { State: 'disabled' },
    SecurityGroups: [{ GroupId: GROUP_ID, GroupName: 'default' }],
    PlatformDetails: 'Linux/UNIX',
    Operator: { Managed: false },
    VpcId: 'vpc-00000000000000001',
    SubnetId: 'subnet-00000000000000007',
    CpuOptions: { CoreCount: 1, ThreadsPerCore: 2 },
    HibernationOptions: { Configured: false },
    StateTransitionReason: '',
    Tags: [{ Key: 'Name', Value: 'web' }],
    BlockDeviceMappings: [
      {
        DeviceName: '/dev/xvda',
        Ebs: {
          VolumeId: ROOT_VOLUME_ID,
          DeleteOnTermination: true,
          Status: 'attached',
          AttachTime: LAUNCH_TIME,
        },
      },
    ],
    NetworkInterfaces: [
      {
        NetworkInterfaceId: 'eni-00000000000000158',
        Attachment: {
          DeviceIndex: 0,
          NetworkCardIndex: 0,
          Status: 'attached',
          DeleteOnTermination: true,
        },
        Association: { PublicIp: '54.0.0.32' },
        Description: '',
        Groups: [{ GroupId: GROUP_ID, GroupName: 'default' }],
        Ipv6Addresses: [{ Ipv6Address: '2600:1f18::1' }],
        PrivateIpAddress: '172.31.0.5',
        PrivateIpAddresses: [
          { Primary: true, PrivateIpAddress: '172.31.0.5' },
          { Primary: false, PrivateIpAddress: '172.31.0.6' },
        ],
        InterfaceType: 'interface',
        SourceDestCheck: true,
      },
    ],
    ...overrides,
  };
}

function reservationsOf(...instances: Instance[]) {
  return {
    Reservations: [{ ReservationId: 'r-0001', OwnerId: '000000000000', Instances: instances }],
  };
}

function serviceError(name: string, message: string) {
  return new EC2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  ec2Mock.reset();
  iamMock.reset();
  cloudWatchMock.reset();
  ec2Mock.on(DescribeVolumesCommand).resolves({});
});

describe('EC2 instances routes', () => {
  describe('GET /', () => {
    it('should list every instance with its status checks and Elastic IP', async () => {
      // Arrange
      const inGroup = instance({
        Placement: { ...instance().Placement, GroupName: 'hpc' },
        IamInstanceProfile: { Arn: PROFILE_ARN },
      });
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(inGroup));
      ec2Mock.on(DescribeInstanceStatusCommand).resolves({
        InstanceStatuses: [
          {
            InstanceId: INSTANCE_ID,
            SystemStatus: { Status: 'ok' },
            InstanceStatus: { Status: 'initializing' },
          },
        ],
      });
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ InstanceId: INSTANCE_ID, PublicIp: '54.0.0.99' }] });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        instances: [
          expect.objectContaining({
            instanceId: INSTANCE_ID,
            name: 'web',
            state: 'running',
            instanceType: 't3.micro',
            statusChecks: { systemStatus: 'ok', instanceStatus: 'initializing' },
            availabilityZone: 'us-east-1a',
            elasticIp: '54.0.0.99',
            ipv6Addresses: ['2600:1f18::1'],
            securityGroups: [{ groupId: GROUP_ID, groupName: 'default' }],
            keyName: null,
            launchTime: LAUNCH_TIME.toISOString(),
            managed: false,
            operator: null,
            hibernationConfigured: false,
            placementGroupName: 'hpc',
            iamInstanceProfileArn: PROFILE_ARN,
            tags: [{ key: 'Name', value: 'web' }],
          }),
        ],
      });
      expect(ec2Mock.commandCalls(DescribeInstanceStatusCommand)[0]?.args[0].input).toEqual({
        IncludeAllInstances: true,
        InstanceIds: undefined,
      });
    });
  });

  describe('GET /:instanceId', () => {
    it('should answer the details with attributes, image, role and Elastic IPs', async () => {
      // Arrange
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolves(reservationsOf(instance({ IamInstanceProfile: { Arn: PROFILE_ARN } })));
      ec2Mock.on(DescribeInstanceStatusCommand).resolves({ InstanceStatuses: [] });
      ec2Mock
        .on(DescribeNetworkInterfacesCommand, {
          Filters: [{ Name: 'attachment.instance-id', Values: [INSTANCE_ID] }],
        })
        .resolves({
          NetworkInterfaces: [
            {
              NetworkInterfaceId: 'eni-00000000000000158',
              Ipv6Prefixes: [{ Ipv6Prefix: '2001:db8:1:1::/80' }],
              Attachment: {
                EnaQueueCount: 4,
                EnaSrdSpecification: {
                  EnaSrdEnabled: true,
                  EnaSrdUdpSpecification: { EnaSrdUdpEnabled: true },
                },
              },
            },
          ],
        });
      ec2Mock.on(DescribeAddressesCommand).resolves({
        Addresses: [
          {
            AllocationId: 'eipalloc-0001',
            PublicIp: '54.0.0.99',
            Domain: 'vpc',
            InstanceId: INSTANCE_ID,
            Tags: [{ Key: 'Name', Value: 'front' }],
          },
        ],
      });
      ec2Mock
        .on(DescribeInstanceAttributeCommand, { Attribute: 'disableApiTermination' })
        .resolves({ DisableApiTermination: { Value: true } })
        .on(DescribeInstanceAttributeCommand, { Attribute: 'disableApiStop' })
        .resolves({ DisableApiStop: { Value: true } })
        .on(DescribeInstanceAttributeCommand, { Attribute: 'instanceInitiatedShutdownBehavior' })
        .resolves({ InstanceInitiatedShutdownBehavior: { Value: 'terminate' } });
      ec2Mock.on(DescribeImagesCommand).resolves({
        Images: [{ Name: 'al2023-ami', ImageLocation: 'amazon/al2023-ami' }],
      });
      ec2Mock.on(DescribeInstanceCreditSpecificationsCommand).resolves({
        InstanceCreditSpecifications: [{ InstanceId: INSTANCE_ID, CpuCredits: 'unlimited' }],
      });
      iamMock.on(ListInstanceProfilesCommand).resolves({
        InstanceProfiles: [
          {
            InstanceProfileName: 'lc-ec2-inst-profile',
            InstanceProfileId: 'AIPA1',
            Arn: PROFILE_ARN,
            Path: '/',
            CreateDate: LAUNCH_TIME,
            Roles: [
              { RoleName: 'web-role', Arn: 'arn', Path: '/', RoleId: 'R', CreateDate: LAUNCH_TIME },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        instance: expect.objectContaining({
          instanceId: INSTANCE_ID,
          instanceArn: `arn:aws:ec2:us-east-1:000000000000:instance/${INSTANCE_ID}`,
          ownerId: '000000000000',
          reservationId: 'r-0001',
          imageName: 'al2023-ami',
          imageLocation: 'amazon/al2023-ami',
          terminationProtection: true,
          stopProtection: true,
          shutdownBehavior: 'terminate',
          cpuCredits: 'unlimited',
          iamRoleName: 'web-role',
          elasticIp: '54.0.0.99',
          elasticIps: [expect.objectContaining({ allocationId: 'eipalloc-0001', name: 'front' })],
          vcpus: 2,
          cpuOptions: { coreCount: 1, threadsPerCore: 2 },
          lifecycle: 'normal',
          placementGroupName: null,
          stateTransitionReason: null,
          networkInterfaces: [
            expect.objectContaining({
              networkInterfaceId: 'eni-00000000000000158',
              deviceIndex: 0,
              description: null,
              secondaryPrivateIpAddresses: ['172.31.0.6'],
              ipv4Prefixes: [],
              ipv6Prefixes: ['2001:db8:1:1::/80'],
              enaExpress: true,
              enaExpressUdp: true,
              enaQueueCount: 4,
            }),
          ],
        }),
      });
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'instance-id', Values: [INSTANCE_ID] },
      ]);
    });

    it('should answer 404 when no instance has the ID', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves({ Reservations: [] });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`);

      // Assert
      expect(response).toEqual({
        status: 404,
        body: {
          error: {
            code: 'InvalidInstanceID.NotFound',
            message: `The instance ID '${INSTANCE_ID}' does not exist`,
          },
        },
      });
    });

    it('should refuse an ID that is not an instance ID', async () => {
      // Act
      const response = await callRoutes(routes, '/vol-0abc');

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('state changes', () => {
    it('should hibernate through StopInstances with Hibernate', async () => {
      // Arrange
      ec2Mock.on(StopInstancesCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/hibernate', 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(StopInstancesCommand)[0]?.args[0].input).toEqual({
        InstanceIds: [INSTANCE_ID],
        Hibernate: true,
      });
    });

    it('should pass the emulator message when hibernation is not configured', async () => {
      // Arrange
      ec2Mock
        .on(StopInstancesCommand)
        .rejects(serviceError('UnsupportedHibernationConfiguration', 'Not configured.'));

      // Act
      const response = await callRoutes(routes, '/hibernate', 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: { code: 'UnsupportedHibernationConfiguration', message: 'Not configured.' },
        },
      });
    });

    it('should refuse an empty instance list', async () => {
      // Act
      const response = await callRoutes(routes, '/stop', 'POST', { instanceIds: [] });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('POST /terminate', () => {
    it('should delete the DeleteOnTermination volumes the emulator leaves in use', async () => {
      // Arrange
      const withDataVolume = instance({
        BlockDeviceMappings: [
          ...(instance().BlockDeviceMappings ?? []),
          { DeviceName: '/dev/sdf', Ebs: { VolumeId: DATA_VOLUME_ID, DeleteOnTermination: false } },
        ],
      });
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(reservationsOf(withDataVolume))
        .resolvesOnce(reservationsOf({ ...withDataVolume, State: { Name: 'shutting-down' } }))
        .resolves(reservationsOf({ ...withDataVolume, State: { Name: 'terminated' } }));
      ec2Mock.on(TerminateInstancesCommand).resolves({});
      ec2Mock
        .on(DescribeVolumesCommand)
        // No Multi-Attach volume
        .resolvesOnce({})
        .resolvesOnce({ Volumes: [{ VolumeId: ROOT_VOLUME_ID, State: 'in-use' }] })
        .resolves({ Volumes: [{ VolumeId: ROOT_VOLUME_ID, State: 'available' }] });
      ec2Mock.on(DetachVolumeCommand).resolves({});
      ec2Mock.on(DeleteVolumeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/terminate', 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DescribeVolumesCommand)[1]?.args[0].input.Filters).toEqual([
        { Name: 'volume-id', Values: [ROOT_VOLUME_ID] },
      ]);
      expect(ec2Mock.commandCalls(DetachVolumeCommand).map((call) => call.args[0].input)).toEqual([
        { VolumeId: ROOT_VOLUME_ID },
      ]);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand).map((call) => call.args[0].input)).toEqual([
        { VolumeId: ROOT_VOLUME_ID },
      ]);
    });

    it('should neither detach nor delete a leftover volume that a live instance uses', async () => {
      // Arrange
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(reservationsOf(instance()))
        .resolvesOnce(reservationsOf(instance({ State: { Name: 'terminated' } })))
        .resolves(
          reservationsOf(instance({ InstanceId: OTHER_INSTANCE_ID, State: { Name: 'running' } })),
        );
      ec2Mock.on(TerminateInstancesCommand).resolves({});
      ec2Mock
        .on(DescribeVolumesCommand)
        // Nobody else used the volume before the instance ended
        .resolvesOnce({})
        .resolves({
          Volumes: [
            {
              VolumeId: ROOT_VOLUME_ID,
              State: 'in-use',
              Attachments: [{ InstanceId: INSTANCE_ID }, { InstanceId: OTHER_INSTANCE_ID }],
            },
          ],
        });

      // Act
      const response = await callRoutes(routes, '/terminate', 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DetachVolumeCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand)).toHaveLength(0);
    });

    it('should keep a Multi-Attach volume that another instance uses', async () => {
      // Arrange
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(reservationsOf(instance({ InstanceId: OTHER_INSTANCE_ID })))
        .resolves(
          reservationsOf(instance({ BlockDeviceMappings: [], State: { Name: 'terminated' } })),
        );
      ec2Mock.on(TerminateInstancesCommand).resolves({});
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [
          {
            VolumeId: DATA_VOLUME_ID,
            State: 'in-use',
            Attachments: [
              { InstanceId: INSTANCE_ID, Device: '/dev/sdf', DeleteOnTermination: true },
              { InstanceId: OTHER_INSTANCE_ID, Device: '/dev/sdf', DeleteOnTermination: true },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/terminate', 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyInstanceAttributeCommand).map((call) => call.args[0].input),
      ).toEqual([
        {
          InstanceId: INSTANCE_ID,
          BlockDeviceMappings: [{ DeviceName: '/dev/sdf', Ebs: { DeleteOnTermination: false } }],
        },
      ]);
      expect(ec2Mock.commandCalls(DetachVolumeCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand)).toHaveLength(0);
    });

    it('should leave the volumes alone when the instance never reaches terminated', async () => {
      // Arrange
      const quickRoutes = createInstancesRoutes(createTestContext(), {
        pollIntervalMs: 0,
        waitTimeoutMs: 0,
      });
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolves(reservationsOf(instance({ State: { Name: 'shutting-down' } })));
      ec2Mock.on(TerminateInstancesCommand).resolves({});

      // Act
      const response = await callRoutes(quickRoutes, '/terminate', 'POST', {
        instanceIds: [INSTANCE_ID, OTHER_INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(TerminateInstancesCommand)[0]?.args[0].input).toEqual({
        InstanceIds: [INSTANCE_ID, OTHER_INSTANCE_ID],
      });
      expect(ec2Mock.commandCalls(DeleteVolumeCommand)).toHaveLength(0);
    });

    it('should answer the termination protection error with the emulator message', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(instance()));
      ec2Mock
        .on(TerminateInstancesCommand)
        .rejects(serviceError('OperationNotPermitted', 'Modify its disableApiTermination.'));

      // Act
      const response = await callRoutes(routes, '/terminate', 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'OperationNotPermitted', message: 'Modify its disableApiTermination.' },
      });
    });
  });

  describe('attributes', () => {
    it('should decode the user data on read and send the raw text on write', async () => {
      // Arrange
      ec2Mock.on(DescribeInstanceAttributeCommand).resolves({
        UserData: { Value: Buffer.from('#!/bin/bash\necho hi\n').toString('base64') },
      });
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

      // Act
      const read = await callRoutes(routes, `/${INSTANCE_ID}/user-data`);
      const write = await callRoutes(routes, `/${INSTANCE_ID}/user-data`, 'PUT', {
        userData: 'echo new',
        loaded: read.body,
      });

      // Assert
      expect(read).toEqual({
        status: 200,
        body: { userData: '#!/bin/bash\necho hi\n', isBinary: false },
      });
      expect(write.status).toBe(204);
      const sent = ec2Mock.commandCalls(ModifyInstanceAttributeCommand)[0]?.args[0].input;
      expect(new TextDecoder().decode(sent?.UserData?.Value)).toBe('echo new');
    });

    it.each([
      ['termination-protection', { enabled: true }, { DisableApiTermination: { Value: true } }],
      [
        'shutdown-behavior',
        { behavior: 'terminate' },
        { InstanceInitiatedShutdownBehavior: { Value: 'terminate' } },
      ],
      ['instance-type', { instanceType: 't3.small' }, { InstanceType: { Value: 't3.small' } }],
    ])('should change %s with ModifyInstanceAttribute', async (path, body, expected) => {
      // Arrange
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/${path}`, 'PUT', body);

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)[0]?.args[0].input).toEqual({
        InstanceId: INSTANCE_ID,
        ...expected,
      });
    });

    it('should change the source/destination check of the primary interface too', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(instance()));
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/source-dest-check`, 'PUT', {
        enabled: false,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock
          .commandCalls(ModifyNetworkInterfaceAttributeCommand)
          .map(({ args }) => args[0].input),
      ).toEqual([
        { NetworkInterfaceId: 'eni-00000000000000158', SourceDestCheck: { Value: false } },
      ]);
      expect(
        ec2Mock.commandCalls(ModifyInstanceAttributeCommand).map(({ args }) => args[0].input),
      ).toEqual([{ InstanceId: INSTANCE_ID, SourceDestCheck: { Value: false } }]);
    });

    it('should put the primary interface back when the instance refuses the check', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(instance()));
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});
      ec2Mock
        .on(ModifyInstanceAttributeCommand)
        .rejects(serviceError('IncorrectInstanceState', 'The instance is ending.'));

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/source-dest-check`, 'PUT', {
        enabled: false,
      });

      // Assert
      expect(response.body).toMatchObject({ error: { message: 'The instance is ending.' } });
      expect(
        ec2Mock
          .commandCalls(ModifyNetworkInterfaceAttributeCommand)
          .map(({ args }) => args[0].input.SourceDestCheck),
      ).toEqual([{ Value: false }, { Value: true }]);
    });

    it('should say that user data is binary instead of answering broken text', async () => {
      // Arrange
      ec2Mock.on(DescribeInstanceAttributeCommand).resolves({
        UserData: { Value: Buffer.from([0x1f, 0x8b, 0x08, 0x00]).toString('base64') },
      });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/user-data`);

      // Assert
      expect(response).toEqual({ status: 200, body: { userData: '', isBinary: true } });
    });

    it('should count the bytes of user data, not its characters', async () => {
      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/user-data`, 'PUT', {
        userData: 'é'.repeat(8193),
        loaded: { userData: '', isBinary: false },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)).toHaveLength(0);
    });

    it('should answer 409 and keep user data that changed after the page loaded', async () => {
      // Arrange
      ec2Mock.on(DescribeInstanceAttributeCommand).resolves({
        UserData: { Value: Buffer.from('echo elsewhere').toString('base64') },
      });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/user-data`, 'PUT', {
        userData: 'echo new',
        loaded: { userData: 'echo old', isBinary: false },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)).toHaveLength(0);
    });

    it('should not give a security group back that was removed after the page loaded', async () => {
      // Arrange
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolves(reservationsOf(instance({ SecurityGroups: [{ GroupId: GROUP_ID }] })));
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

      // Act
      await callRoutes(routes, `/${INSTANCE_ID}/security-groups`, 'PUT', {
        loadedGroupIds: [GROUP_ID, 'sg-0000000000000000d'],
        groupIds: [GROUP_ID, 'sg-0000000000000000d', 'sg-0000000000000000b'],
      });

      // Assert
      expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)[0]?.args[0].input.Groups).toEqual(
        [GROUP_ID, 'sg-0000000000000000b'],
      );
    });

    it('should refuse a security group list without the groups that the page showed', async () => {
      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/security-groups`, 'PUT', {
        groupIds: [GROUP_ID],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });

    it('should leave a security group alone that was added after the page loaded', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves(
        reservationsOf(
          instance({
            SecurityGroups: [{ GroupId: GROUP_ID }, { GroupId: 'sg-0000000000000000c' }],
          }),
        ),
      );
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

      // Act
      const added = await callRoutes(routes, `/${INSTANCE_ID}/security-groups`, 'PUT', {
        loadedGroupIds: [GROUP_ID],
        groupIds: ['sg-0000000000000000b'],
      });

      // Assert
      expect(added.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)[0]?.args[0].input.Groups).toEqual(
        ['sg-0000000000000000c', 'sg-0000000000000000b'],
      );
    });

    it('should answer 409 when the groups that are left were removed elsewhere', async () => {
      // Arrange
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolves(
          reservationsOf(instance({ SecurityGroups: [{ GroupId: 'sg-0000000000000000b' }] })),
        );

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/security-groups`, 'PUT', {
        loadedGroupIds: [GROUP_ID, 'sg-0000000000000000b'],
        groupIds: [GROUP_ID],
      });

      // Assert
      expect(response.status).toBe(409);
      expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)).toHaveLength(0);
    });

    it('should refuse a security group change without groups', async () => {
      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/security-groups`, 'PUT', {
        loadedGroupIds: [GROUP_ID],
        groupIds: [],
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should send every metadata option', async () => {
      // Arrange
      ec2Mock.on(ModifyInstanceMetadataOptionsCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/metadata-options`, 'PUT', {
        httpEndpoint: 'enabled',
        httpTokens: 'optional',
        httpPutResponseHopLimit: 3,
        httpProtocolIpv6: 'disabled',
        instanceMetadataTags: 'enabled',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyInstanceMetadataOptionsCommand)[0]?.args[0].input).toEqual({
        InstanceId: INSTANCE_ID,
        HttpEndpoint: 'enabled',
        HttpTokens: 'optional',
        HttpPutResponseHopLimit: 3,
        HttpProtocolIpv6: 'disabled',
        InstanceMetadataTags: 'enabled',
      });
    });

    it('should leave out the metadata options that did not change', async () => {
      // Arrange
      ec2Mock.on(ModifyInstanceMetadataOptionsCommand).resolves({});

      // Act
      await callRoutes(routes, `/${INSTANCE_ID}/metadata-options`, 'PUT', {
        instanceMetadataTags: 'enabled',
      });

      // Assert
      expect(ec2Mock.commandCalls(ModifyInstanceMetadataOptionsCommand)[0]?.args[0].input).toEqual({
        InstanceId: INSTANCE_ID,
        InstanceMetadataTags: 'enabled',
      });
    });

    it('should turn detailed monitoring on and off', async () => {
      // Arrange
      ec2Mock.on(MonitorInstancesCommand).resolves({});
      ec2Mock.on(UnmonitorInstancesCommand).resolves({});

      // Act
      await callRoutes(routes, `/${INSTANCE_ID}/monitoring`, 'PUT', { enabled: true });
      await callRoutes(routes, `/${INSTANCE_ID}/monitoring`, 'PUT', { enabled: false });

      // Assert
      expect(ec2Mock.commandCalls(MonitorInstancesCommand)).toHaveLength(1);
      expect(ec2Mock.commandCalls(UnmonitorInstancesCommand)).toHaveLength(1);
    });
  });

  describe('PUT /:instanceId/iam-instance-profile', () => {
    it('should associate a profile when the instance has none', async () => {
      // Arrange
      ec2Mock.on(DescribeIamInstanceProfileAssociationsCommand).resolves({
        IamInstanceProfileAssociations: [
          { AssociationId: 'iip-assoc-old', State: 'disassociated' },
        ],
      });
      ec2Mock.on(AssociateIamInstanceProfileCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/iam-instance-profile`, 'PUT', {
        instanceProfileArn: PROFILE_ARN,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(AssociateIamInstanceProfileCommand)[0]?.args[0].input).toEqual({
        InstanceId: INSTANCE_ID,
        IamInstanceProfile: { Arn: PROFILE_ARN },
      });
    });

    it('should replace the current association', async () => {
      // Arrange
      ec2Mock.on(DescribeIamInstanceProfileAssociationsCommand).resolves({
        IamInstanceProfileAssociations: [{ AssociationId: 'iip-assoc-1', State: 'associated' }],
      });
      ec2Mock.on(ReplaceIamInstanceProfileAssociationCommand).resolves({});

      // Act
      await callRoutes(routes, `/${INSTANCE_ID}/iam-instance-profile`, 'PUT', {
        instanceProfileArn: PROFILE_ARN,
      });

      // Assert
      expect(
        ec2Mock.commandCalls(ReplaceIamInstanceProfileAssociationCommand)[0]?.args[0].input,
      ).toEqual({ AssociationId: 'iip-assoc-1', IamInstanceProfile: { Arn: PROFILE_ARN } });
    });

    it('should remove the profile when none is chosen', async () => {
      // Arrange
      ec2Mock.on(DescribeIamInstanceProfileAssociationsCommand).resolves({
        IamInstanceProfileAssociations: [{ AssociationId: 'iip-assoc-1', State: 'associated' }],
      });
      ec2Mock.on(DisassociateIamInstanceProfileCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/iam-instance-profile`, 'PUT', {
        instanceProfileArn: null,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DisassociateIamInstanceProfileCommand)[0]?.args[0].input).toEqual(
        { AssociationId: 'iip-assoc-1' },
      );
    });
  });

  describe('troubleshooting and tabs', () => {
    it('should decode the console output', async () => {
      // Arrange
      ec2Mock.on(GetConsoleOutputCommand).resolves({
        Output: Buffer.from('[    0.000000] Linux version 6.1.0').toString('base64'),
        Timestamp: LAUNCH_TIME,
      });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/console-output`);

      // Assert
      expect(response.body).toEqual({
        consoleOutput: {
          output: '[    0.000000] Linux version 6.1.0',
          timestamp: LAUNCH_TIME.toISOString(),
        },
      });
    });

    it('should read the rules of the instance security groups', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(instance()));
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: 'sgr-1',
            GroupId: GROUP_ID,
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
            CidrIpv4: '0.0.0.0/0',
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/security-group-rules`);

      // Assert
      expect(response.body).toEqual({
        securityGroupRules: [
          expect.objectContaining({
            securityGroupRuleId: 'sgr-1',
            isEgress: false,
            fromPort: 22,
            cidrIpv4: '0.0.0.0/0',
            referencedGroupId: null,
          }),
        ],
      });
      expect(
        ec2Mock.commandCalls(DescribeSecurityGroupRulesCommand)[0]?.args[0].input.Filters,
      ).toEqual([{ Name: 'group-id', Values: [GROUP_ID] }]);
    });

    it('should join the block devices with their volumes', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(instance()));
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [
          {
            VolumeId: ROOT_VOLUME_ID,
            Size: 8,
            State: 'in-use',
            VolumeType: 'gp3',
            Encrypted: false,
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}/block-devices`);

      // Assert
      expect(response.body).toEqual({
        blockDevices: [
          {
            deviceName: '/dev/xvda',
            volumeId: ROOT_VOLUME_ID,
            attachmentStatus: 'attached',
            attachTime: LAUNCH_TIME.toISOString(),
            deleteOnTermination: true,
            sizeGiB: 8,
            volumeState: 'in-use',
            volumeType: 'gp3',
            encrypted: false,
            kmsKeyId: null,
          },
        ],
      });
    });
  });

  describe('GET /:instanceId/metrics', () => {
    const START_MS = Date.parse('2026-12-08T10:00:00.000Z');
    const END_MS = Date.parse('2026-12-08T11:00:00.000Z');

    it('should read the AWS/EC2 metrics of the instance for the window', async () => {
      // Arrange
      cloudWatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          {
            Id: 'cpuUtilization',
            Timestamps: [new Date('2026-12-08T10:05:00.000Z')],
            Values: [0],
          },
        ],
      });

      // Act
      const response = await callRoutes(
        routes,
        `/${INSTANCE_ID}/metrics?startTime=${START_MS}&endTime=${END_MS}&period=300`,
      );

      // Assert
      const { metrics } = response.body as { metrics: Array<{ id: string; points: unknown[] }> };
      expect(metrics.map((metric) => metric.id)).toEqual([
        'cpuUtilization',
        'statusCheckFailed',
        'statusCheckFailedInstance',
        'statusCheckFailedSystem',
        'networkIn',
        'networkOut',
        'networkPacketsIn',
        'networkPacketsOut',
        'diskReadBytes',
        'diskReadOps',
        'diskWriteBytes',
        'diskWriteOps',
        'metadataNoToken',
      ]);
      expect(metrics[0]?.points).toEqual([{ timestamp: '2026-12-08T10:05:00.000Z', value: 0 }]);
      const input = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
      expect(input?.StartTime).toEqual(new Date(START_MS));
      expect(input?.EndTime).toEqual(new Date(END_MS));
      expect(input?.MetricDataQueries?.[0]?.MetricStat).toEqual({
        Metric: {
          Namespace: 'AWS/EC2',
          MetricName: 'CPUUtilization',
          Dimensions: [{ Name: 'InstanceId', Value: INSTANCE_ID }],
        },
        Period: 300,
        Stat: 'Average',
      });
    });

    it('should reject a window without a period', async () => {
      // Act
      const response = await callRoutes(
        routes,
        `/${INSTANCE_ID}/metrics?startTime=${START_MS}&endTime=${END_MS}`,
      );

      // Assert
      expect(response.status).toBe(400);
      expect(cloudWatchMock.commandCalls(GetMetricDataCommand)).toHaveLength(0);
    });
  });

  describe('GET /:instanceId/volume-metrics', () => {
    it('should answer rates per second for each volume of the instance', async () => {
      // Arrange
      const start = Date.parse('2026-12-08T10:00:00.000Z');
      const end = Date.parse('2026-12-08T11:00:00.000Z');
      const timestamp = '2026-12-08T10:05:00.000Z';
      ec2Mock.on(DescribeInstancesCommand).resolves(reservationsOf(instance()));
      ec2Mock.on(DescribeVolumesCommand).resolves({ Volumes: [{ VolumeId: ROOT_VOLUME_ID }] });
      cloudWatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          { Id: 'readThroughput', Timestamps: [new Date(timestamp)], Values: [614_400] },
          { Id: 'writeOperations', Timestamps: [new Date(timestamp)], Values: [600] },
        ],
      });

      // Act
      const response = await callRoutes(
        routes,
        `/${INSTANCE_ID}/volume-metrics?startTime=${start}&endTime=${end}&period=300`,
      );

      // Assert
      expect(response.body).toEqual({
        volumeMetrics: [
          {
            volumeId: ROOT_VOLUME_ID,
            metrics: [
              { id: 'readThroughput', label: 'VolumeReadBytes', points: [{ timestamp, value: 2 }] },
              { id: 'writeThroughput', label: 'VolumeWriteBytes', points: [] },
              { id: 'readOperations', label: 'VolumeReadOps', points: [] },
              { id: 'writeOperations', label: 'VolumeWriteOps', points: [{ timestamp, value: 2 }] },
            ],
          },
        ],
      });
      const input = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
      expect(input?.MetricDataQueries?.[0]?.MetricStat).toEqual({
        Metric: {
          Namespace: 'AWS/EBS',
          MetricName: 'VolumeReadBytes',
          Dimensions: [{ Name: 'VolumeId', Value: ROOT_VOLUME_ID }],
        },
        Period: 300,
        Stat: 'Sum',
      });
    });
  });
});
