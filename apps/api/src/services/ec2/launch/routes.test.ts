import {
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  DescribeInstanceTypeOfferingsCommand,
  DescribeLaunchTemplateVersionsCommand,
  DescribeSubnetsCommand,
  EC2Client,
  EC2ServiceException,
  RunInstancesCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createLaunchRoutes } from './routes.js';

const IMAGE_ID = 'ami-0000000000000004c';
const VPC_ID = 'vpc-00000000000000001';
const SUBNET_A = 'subnet-00000000000000007';
const SUBNET_B = 'subnet-00000000000000009';
const SUBNET_C = 'subnet-0000000000000000b';
const NEW_GROUP_ID = 'sg-00000000000000120';
const INSTANCE_ID = 'i-0000000000000002b';
const SNAPSHOT_ID = 'snap-00000000000000261';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const TEMPLATE_ID = 'lt-00000000000000118';
const HOST_ID = 'h-0000000000000000a';

const ec2Mock = mockClient(EC2Client);
const routes = createLaunchRoutes(createTestContext());

function serviceError(name: string, message: string, httpStatusCode = 400) {
  return new EC2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode },
  });
}

const DRY_RUN_PASSED = serviceError(
  'DryRunOperation',
  'Request would have succeeded, but DryRun flag is set.',
  412,
);

const WIZARD_GROUP = {
  groupName: 'launch-wizard-2',
  description: 'launch-wizard-2 created 2026-11-15T10:00:00.000Z',
  vpcId: VPC_ID,
  ingress: [
    { port: 22, cidr: '0.0.0.0/0' },
    { port: 443, cidr: '0.0.0.0/0' },
  ],
};

/** DryRun passes; the real call launches one instance. */
function mockRunInstances(): void {
  ec2Mock
    .on(RunInstancesCommand, { DryRun: true })
    .rejects(DRY_RUN_PASSED)
    .on(RunInstancesCommand, { DryRun: undefined })
    .resolves({
      Instances: [{ InstanceId: INSTANCE_ID }],
    });
}

function realRunInput() {
  return ec2Mock.commandCalls(RunInstancesCommand).find((call) => !call.args[0].input.DryRun)
    ?.args[0].input;
}

function mockDefaultSubnets(): void {
  ec2Mock.on(DescribeSubnetsCommand).resolves({
    Subnets: [
      { SubnetId: SUBNET_C, AvailabilityZone: 'us-east-1c', DefaultForAz: true },
      { SubnetId: SUBNET_A, AvailabilityZone: 'us-east-1a', DefaultForAz: true },
      { SubnetId: SUBNET_B, AvailabilityZone: 'us-east-1b', DefaultForAz: true },
    ],
  });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 launch routes', () => {
  describe('POST /', () => {
    it('should create the launch-wizard group with its rules and launch into it', async () => {
      // Arrange
      mockRunInstances();
      ec2Mock.on(CreateSecurityGroupCommand).resolves({ GroupId: NEW_GROUP_ID });
      ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 2,
        settings: {
          imageId: IMAGE_ID,
          instanceType: 't3.micro',
          keyName: 'deploy',
          subnetId: SUBNET_A,
          tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
          userData: 'IyEvYmluL2Jhc2g=',
        },
        createSecurityGroup: WIZARD_GROUP,
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: {
          launch: {
            instanceIds: [INSTANCE_ID],
            securityGroupId: NEW_GROUP_ID,
            steps: [
              { name: 'Initializing requests', status: 'succeeded' },
              { name: 'Creating security groups', status: 'succeeded' },
              { name: 'Creating security group rules', status: 'succeeded' },
              { name: 'Launch initiation', status: 'succeeded' },
            ],
          },
        },
      });
      expect(realRunInput()).toEqual({
        MinCount: 2,
        MaxCount: 2,
        ImageId: IMAGE_ID,
        InstanceType: 't3.micro',
        KeyName: 'deploy',
        SubnetId: SUBNET_A,
        SecurityGroupIds: [NEW_GROUP_ID],
        TagSpecifications: [{ ResourceType: 'instance', Tags: [{ Key: 'Name', Value: 'web' }] }],
        UserData: 'IyEvYmluL2Jhc2g=',
      });
      expect(
        ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)[0]?.args[0].input,
      ).toMatchObject({
        GroupId: NEW_GROUP_ID,
        IpPermissions: [
          { IpProtocol: 'tcp', FromPort: 22, ToPort: 22 },
          { IpProtocol: 'tcp', FromPort: 443, ToPort: 443 },
        ],
      });
    });

    it('should pick a default subnet in a zone that offers the instance type', async () => {
      // Arrange
      mockRunInstances();
      mockDefaultSubnets();
      ec2Mock.on(DescribeInstanceTypeOfferingsCommand).resolves({
        InstanceTypeOfferings: [
          { InstanceType: 't3.micro', Location: 'us-east-1b' },
          { InstanceType: 't3.micro', Location: 'us-east-1c' },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: { imageId: IMAGE_ID, instanceType: 't3.micro', associatePublicIpAddress: false },
        pickSubnet: { vpcId: VPC_ID },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(realRunInput()?.NetworkInterfaces).toEqual([
        {
          DeviceIndex: 0,
          SubnetId: SUBNET_B,
          AssociatePublicIpAddress: false,
          DeleteOnTermination: true,
        },
      ]);
      expect(
        ec2Mock.commandCalls(DescribeInstanceTypeOfferingsCommand)[0]?.args[0].input,
      ).toMatchObject({
        LocationType: 'availability-zone',
        Filters: [{ Name: 'instance-type', Values: ['t3.micro'] }],
      });
    });

    it('should pick the subnet of the zone that the reserved capacity is in', async () => {
      // Arrange
      mockRunInstances();
      mockDefaultSubnets();
      ec2Mock.on(DescribeInstanceTypeOfferingsCommand).resolves({
        InstanceTypeOfferings: [
          { InstanceType: 't3.micro', Location: 'us-east-1a' },
          { InstanceType: 't3.micro', Location: 'us-east-1b' },
        ],
      });
      const launchIn = (availabilityZone: string) =>
        callRoutes(routes, '/', 'POST', {
          count: 1,
          settings: { imageId: IMAGE_ID, instanceType: 't3.micro' },
          pickSubnet: { vpcId: VPC_ID, availabilityZone },
        });

      // Act
      const launched = await launchIn('us-east-1b');
      const refused = await launchIn('us-east-1z');

      // Assert
      expect(launched.status).toBe(201);
      expect(realRunInput()?.SubnetId).toBe(SUBNET_B);
      expect(refused.status).toBe(400);
      expect(refused.body).toMatchObject({
        error: { message: `The VPC ${VPC_ID} has no subnet in us-east-1z.` },
      });
    });

    it('should launch onto a Dedicated Host, only with the host tenancy', async () => {
      // Arrange
      mockRunInstances();
      const settings = { imageId: IMAGE_ID, instanceType: 'm5.large', hostId: HOST_ID };

      // Act
      const launched = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: { ...settings, tenancy: 'host' },
      });
      const refused = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: { ...settings, tenancy: 'dedicated' },
      });

      // Assert
      expect(launched.status).toBe(201);
      expect(realRunInput()?.Placement).toEqual({ Tenancy: 'host', HostId: HOST_ID });
      expect(refused.status).toBe(400);
    });

    it('should put the network settings on interfaces and fill in the subnet of the others', async () => {
      // Arrange
      mockRunInstances();

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: {
          imageId: IMAGE_ID,
          subnetId: SUBNET_A,
          securityGroupIds: ['sg-0a'],
          primaryInterface: {
            description: 'first',
            privateIpAddress: '172.31.0.50',
            secondaryPrivateIpAddressCount: 2,
            enaExpress: true,
            enaExpressUdp: false,
            enaQueueCount: 4,
          },
          additionalInterfaces: [
            { interfaceType: 'efa', securityGroupIds: ['sg-0b'], deleteOnTermination: false },
            { networkInterfaceId: 'eni-0c', description: 'not sent' },
          ],
        },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(realRunInput()?.SubnetId).toBeUndefined();
      expect(realRunInput()?.SecurityGroupIds).toBeUndefined();
      expect(realRunInput()?.NetworkInterfaces).toEqual([
        {
          DeviceIndex: 0,
          SubnetId: SUBNET_A,
          Groups: ['sg-0a'],
          Description: 'first',
          PrivateIpAddress: '172.31.0.50',
          SecondaryPrivateIpAddressCount: 2,
          EnaSrdSpecification: {
            EnaSrdEnabled: true,
            EnaSrdUdpSpecification: { EnaSrdUdpEnabled: false },
          },
          EnaQueueCount: 4,
          DeleteOnTermination: true,
        },
        {
          DeviceIndex: 1,
          SubnetId: SUBNET_A,
          Groups: ['sg-0b'],
          InterfaceType: 'efa',
          DeleteOnTermination: false,
        },
        { DeviceIndex: 2, NetworkInterfaceId: 'eni-0c' },
      ]);
    });

    it('should send every volume and the tags of volumes and interfaces with the launch', async () => {
      // Arrange
      mockRunInstances();

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: {
          imageId: IMAGE_ID,
          rootVolume: { deviceName: '/dev/xvda', sizeGiB: 10, volumeType: 'gp3' },
          additionalVolumes: [
            {
              deviceName: '/dev/sdf',
              sizeGiB: 20,
              volumeType: 'gp3',
              iops: 4000,
              throughput: 250,
              encrypted: true,
              kmsKeyId: KEY_ARN,
              deleteOnTermination: false,
            },
            { deviceName: '/dev/sdg', snapshotId: SNAPSHOT_ID, volumeType: 'st1' },
          ],
          tagSpecifications: [
            { resourceType: 'volume', tags: [{ key: 'Name', value: 'web-data' }] },
            { resourceType: 'network-interface', tags: [{ key: 'team', value: 'web' }] },
          ],
        },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(realRunInput()).toEqual({
        MinCount: 1,
        MaxCount: 1,
        ImageId: IMAGE_ID,
        BlockDeviceMappings: [
          { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 10, VolumeType: 'gp3' } },
          {
            DeviceName: '/dev/sdf',
            Ebs: {
              VolumeSize: 20,
              VolumeType: 'gp3',
              Iops: 4000,
              Throughput: 250,
              Encrypted: true,
              KmsKeyId: KEY_ARN,
              DeleteOnTermination: false,
            },
          },
          { DeviceName: '/dev/sdg', Ebs: { SnapshotId: SNAPSHOT_ID, VolumeType: 'st1' } },
        ],
        TagSpecifications: [
          { ResourceType: 'volume', Tags: [{ Key: 'Name', Value: 'web-data' }] },
          { ResourceType: 'network-interface', Tags: [{ Key: 'team', Value: 'web' }] },
        ],
      });
    });

    it('should refuse a root volume of a type that cannot be booted from', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: {
          imageId: IMAGE_ID,
          rootVolume: { deviceName: '/dev/xvda', sizeGiB: 125, volumeType: 'st1' },
        },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(RunInstancesCommand)).toHaveLength(0);
    });

    it('should send only the overrides of a launch from a template', async () => {
      // Arrange
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
        LaunchTemplateVersions: [
          { LaunchTemplateData: { InstanceType: 't3.micro', ImageId: IMAGE_ID } },
        ],
      });
      mockRunInstances();

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        source: {
          launchTemplateId: TEMPLATE_ID,
          version: '2',
          settings: { instanceType: 't3.micro', imageId: IMAGE_ID },
        },
        settings: { instanceType: 't3.small', imageId: IMAGE_ID },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(realRunInput()).toEqual({
        MinCount: 1,
        MaxCount: 1,
        LaunchTemplate: { LaunchTemplateId: TEMPLATE_ID, Version: '2' },
        InstanceType: 't3.small',
      });
    });

    it('should stop before creating anything when the dry run fails', async () => {
      // Arrange
      ec2Mock
        .on(RunInstancesCommand)
        .rejects(
          serviceError(
            'Unsupported',
            'Your requested instance type (t3.micro) is not supported in your requested Availability Zone (us-east-1c).',
          ),
        );

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: { imageId: IMAGE_ID, instanceType: 't3.micro', subnetId: SUBNET_C },
        createSecurityGroup: WIZARD_GROUP,
      });

      // Assert
      expect(response.status).toBe(400);
      expect((response.body as { error: { code: string } }).error.code).toBe('Unsupported');
      expect(ec2Mock.commandCalls(CreateSecurityGroupCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(RunInstancesCommand)).toHaveLength(1);
    });

    it('should delete the group it created when the launch fails', async () => {
      // Arrange
      ec2Mock
        .on(RunInstancesCommand, { DryRun: true })
        .rejects(DRY_RUN_PASSED)
        .on(RunInstancesCommand, { DryRun: undefined })
        .rejects(serviceError('InstanceLimitExceeded', 'You have requested more instances.'));
      ec2Mock.on(CreateSecurityGroupCommand).resolves({ GroupId: NEW_GROUP_ID });
      ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({ Return: true });
      ec2Mock.on(DeleteSecurityGroupCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: { imageId: IMAGE_ID },
        createSecurityGroup: WIZARD_GROUP,
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: { code: 'InstanceLimitExceeded', message: 'You have requested more instances.' },
        },
      });
      expect(ec2Mock.commandCalls(DeleteSecurityGroupCommand)[0]?.args[0].input).toEqual({
        GroupId: NEW_GROUP_ID,
      });
    });

    it('should refuse a launch with neither an AMI nor a launch template', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        count: 1,
        settings: { instanceType: 't3.micro' },
      });

      // Assert
      expect(response.status).toBe(400);
      expect((response.body as { error: { message: string } }).error.message).toContain(
        'Choose an AMI or a launch template',
      );
      expect(ec2Mock.commandCalls(RunInstancesCommand)).toHaveLength(0);
    });
  });

  describe('POST /preview', () => {
    it('should return the requests with a placeholder for the new group', async () => {
      // Arrange
      mockDefaultSubnets();
      ec2Mock.on(DescribeInstanceTypeOfferingsCommand).resolves({
        InstanceTypeOfferings: [{ InstanceType: 't3.micro', Location: 'us-east-1a' }],
      });

      // Act
      const response = await callRoutes(routes, '/preview', 'POST', {
        count: 1,
        settings: { imageId: IMAGE_ID, instanceType: 't3.micro' },
        pickSubnet: { vpcId: VPC_ID },
        createSecurityGroup: { ...WIZARD_GROUP, ingress: [] },
      });

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          preview: {
            createSecurityGroup: {
              GroupName: 'launch-wizard-2',
              Description: WIZARD_GROUP.description,
              VpcId: VPC_ID,
            },
            authorizeSecurityGroupIngress: null,
            runInstances: {
              MinCount: 1,
              MaxCount: 1,
              ImageId: IMAGE_ID,
              InstanceType: 't3.micro',
              SubnetId: SUBNET_A,
              SecurityGroupIds: ['<new security group id>'],
            },
          },
        },
      });
      expect(ec2Mock.commandCalls(RunInstancesCommand)).toHaveLength(0);
    });
  });
});
