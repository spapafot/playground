import {
  AuthorizeSecurityGroupIngressCommand,
  CreateLaunchTemplateCommand,
  CreateLaunchTemplateVersionCommand,
  CreateSecurityGroupCommand,
  DeleteLaunchTemplateCommand,
  DeleteLaunchTemplateVersionsCommand,
  DeleteSecurityGroupCommand,
  DescribeInstanceTypesCommand,
  DescribeLaunchTemplateVersionsCommand,
  DescribeLaunchTemplatesCommand,
  EC2Client,
  EC2ServiceException,
  GetLaunchTemplateDataCommand,
  ModifyLaunchTemplateCommand,
  type RequestLaunchTemplateData,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createLaunchTemplatesRoutes } from './routes.js';

const TEMPLATE_ID = 'lt-00000000000000118';
const TEMPLATE_NAME = 'lc-ec2-launch-web';
const IMAGE_ID = 'ami-0000000000000004c';
const SUBNET_ID = 'subnet-00000000000000007';
const GROUP_ID = 'sg-00000000000000116';
const NEW_GROUP_ID = 'sg-00000000000000120';
const VPC_ID = 'vpc-00000000000000001';
const CREATED_BY = 'arn:aws:iam::000000000000:root';
const CREATE_TIME = new Date('2026-11-15T09:22:42.992Z');

const ec2Mock = mockClient(EC2Client);
const routes = createLaunchTemplatesRoutes(createTestContext());

/** The settings of Advanced details that are not on by default. */
const ADVANCED_SETTINGS = {
  hostnameOptions: {
    hostnameType: 'resource-name',
    resourceNameDnsARecord: true,
    resourceNameDnsAaaaRecord: false,
  },
  autoRecovery: 'disabled',
  stopProtection: true,
  ebsOptimized: true,
  bandwidthWeighting: 'vpc-1',
  spot: {
    maxPrice: '0.05',
    requestType: 'persistent',
    validUntil: '2027-01-01T00:00:00.000Z',
    interruptionBehavior: 'stop',
  },
  nitroEnclave: true,
  cpuOptions: { coreCount: 1, threadsPerCore: 1, nestedVirtualization: 'enabled' },
  metadataOptions: { httpProtocolIpv6: 'enabled' },
};
const ADVANCED_DATA: RequestLaunchTemplateData = {
  PrivateDnsNameOptions: {
    HostnameType: 'resource-name',
    EnableResourceNameDnsARecord: true,
    EnableResourceNameDnsAAAARecord: false,
  },
  MaintenanceOptions: { AutoRecovery: 'disabled' },
  DisableApiStop: true,
  EbsOptimized: true,
  NetworkPerformanceOptions: { BandwidthWeighting: 'vpc-1' },
  InstanceMarketOptions: {
    MarketType: 'spot',
    SpotOptions: {
      MaxPrice: '0.05',
      SpotInstanceType: 'persistent',
      ValidUntil: new Date('2027-01-01T00:00:00.000Z'),
      InstanceInterruptionBehavior: 'stop',
    },
  },
  EnclaveOptions: { Enabled: true },
  CpuOptions: { CoreCount: 1, ThreadsPerCore: 1, NestedVirtualization: 'enabled' },
  MetadataOptions: { HttpProtocolIpv6: 'enabled' },
};

function serviceError(name: string, message: string) {
  return new EC2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

const TEMPLATE = {
  LaunchTemplateId: TEMPLATE_ID,
  LaunchTemplateName: TEMPLATE_NAME,
  CreateTime: CREATE_TIME,
  CreatedBy: CREATED_BY,
  DefaultVersionNumber: 1,
  LatestVersionNumber: 2,
  Tags: [{ Key: 'team', Value: 'web' }],
};

const WIZARD_GROUP = {
  groupName: 'launch-wizard-1',
  description: 'launch-wizard-1 created 2026-11-15T10:00:00.000Z',
  vpcId: VPC_ID,
  ingress: [{ port: 22, cidr: '0.0.0.0/0' }],
};

const HOST_ID = 'h-0000000000000000a';

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 launch templates routes', () => {
  describe('GET /', () => {
    it('should list the templates with their versions, creator and tags', async () => {
      // Arrange
      ec2Mock.on(DescribeLaunchTemplatesCommand).resolves({ LaunchTemplates: [TEMPLATE] });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          launchTemplates: [
            {
              launchTemplateId: TEMPLATE_ID,
              launchTemplateName: TEMPLATE_NAME,
              defaultVersionNumber: 1,
              latestVersionNumber: 2,
              createTime: '2026-11-15T09:22:42.992Z',
              createdBy: CREATED_BY,
              tags: [{ key: 'team', value: 'web' }],
            },
          ],
        },
      });
    });
  });

  describe('GET /:launchTemplateId', () => {
    it('should return the template with its versions newest first and flat data', async () => {
      // Arrange
      ec2Mock.on(DescribeLaunchTemplatesCommand).resolves({ LaunchTemplates: [TEMPLATE] });
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
        LaunchTemplateVersions: [
          {
            LaunchTemplateId: TEMPLATE_ID,
            LaunchTemplateName: TEMPLATE_NAME,
            VersionNumber: 1,
            VersionDescription: 'web servers',
            DefaultVersion: true,
            CreateTime: CREATE_TIME,
            CreatedBy: CREATED_BY,
            LaunchTemplateData: {
              ImageId: IMAGE_ID,
              InstanceType: 't3.micro',
              NetworkInterfaces: [
                {
                  DeviceIndex: 0,
                  SubnetId: SUBNET_ID,
                  Groups: [GROUP_ID],
                  AssociatePublicIpAddress: false,
                },
              ],
              BlockDeviceMappings: [
                { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 12, VolumeType: 'gp3' } },
              ],
              TagSpecifications: [
                { ResourceType: 'volume', Tags: [{ Key: 'Name', Value: 'web-root' }] },
              ],
              MetadataOptions: { HttpTokens: 'required', HttpPutResponseHopLimit: 2 },
              Placement: { Tenancy: 'dedicated' },
              UserData: 'IyEvYmluL2Jhc2g=',
            },
          },
          {
            LaunchTemplateId: TEMPLATE_ID,
            LaunchTemplateName: TEMPLATE_NAME,
            VersionNumber: 2,
            DefaultVersion: false,
            LaunchTemplateData: {
              InstanceType: 't3.small',
              Placement: { Tenancy: 'host', HostId: HOST_ID },
            },
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}`);

      // Assert
      expect(response.status).toBe(200);
      const { launchTemplate } = response.body as {
        launchTemplate: { versions: Array<{ versionNumber: number; data: object }> };
      };
      expect(launchTemplate.versions.map((version) => version.versionNumber)).toEqual([2, 1]);
      expect(launchTemplate.versions[0]?.data).toMatchObject({ tenancy: 'host', hostId: HOST_ID });
      expect(launchTemplate.versions[1]?.data).toMatchObject({
        imageId: IMAGE_ID,
        instanceType: 't3.micro',
        subnetId: SUBNET_ID,
        securityGroupIds: [GROUP_ID],
        associatePublicIpAddress: false,
        tenancy: 'dedicated',
        blockDevices: [
          expect.objectContaining({
            deviceName: '/dev/xvda',
            volumeSizeGiB: 12,
            volumeType: 'gp3',
          }),
        ],
        tagSpecifications: [{ resourceType: 'volume', tags: [{ key: 'Name', value: 'web-root' }] }],
        metadataOptions: expect.objectContaining({ httpTokens: 'required' }),
        userData: 'IyEvYmluL2Jhc2g=',
        keyName: null,
      });
    });

    it('should read the settings of Advanced details', async () => {
      // Arrange
      ec2Mock.on(DescribeLaunchTemplatesCommand).resolves({ LaunchTemplates: [TEMPLATE] });
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
        LaunchTemplateVersions: [{ VersionNumber: 1, LaunchTemplateData: ADVANCED_DATA }],
      });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}`);

      // Assert
      const { launchTemplate } = response.body as {
        launchTemplate: { versions: Array<{ data: object }> };
      };
      const { spot, metadataOptions, ...settings } = ADVANCED_SETTINGS;
      expect(launchTemplate.versions[0]?.data).toMatchObject({
        ...settings,
        instanceMarketType: 'spot',
        spotOptions: spot,
        metadataOptions: { ...metadataOptions, httpTokens: null },
      });
    });

    it('should answer 404 for a template that does not exist', async () => {
      // Arrange
      ec2Mock
        .on(DescribeLaunchTemplatesCommand)
        .rejects(serviceError('InvalidLaunchTemplateId.NotFound', 'does not exist'));
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({ LaunchTemplateVersions: [] });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}`);

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('GET /instance-data/:instanceId', () => {
    const PATH = '/instance-data/i-0a';

    it('should leave out what belongs to the one instance', async () => {
      // Arrange
      ec2Mock.on(GetLaunchTemplateDataCommand).resolves({
        LaunchTemplateData: {
          ImageId: IMAGE_ID,
          InstanceType: 't3.micro',
          DisableApiStop: true,
          CpuOptions: { CoreCount: 1, ThreadsPerCore: 2 },
          Placement: { AvailabilityZone: 'us-east-1a', GroupName: '', Tenancy: 'default' },
          NetworkInterfaces: [
            {
              DeviceIndex: 0,
              NetworkInterfaceId: 'eni-0a',
              PrivateIpAddress: '172.31.0.4',
              PrivateIpAddresses: [
                { Primary: true, PrivateIpAddress: '172.31.0.4' },
                { Primary: false, PrivateIpAddress: '172.31.0.5' },
              ],
              AssociatePublicIpAddress: true,
              SubnetId: SUBNET_ID,
              Groups: [GROUP_ID],
            },
          ],
          TagSpecifications: [
            {
              ResourceType: 'instance',
              Tags: [
                { Key: 'aws:autoscaling:groupName', Value: 'web' },
                { Key: 'Name', Value: 'web-1' },
              ],
            },
          ],
        },
      });
      ec2Mock
        .on(DescribeInstanceTypesCommand, { InstanceTypes: ['t3.micro'] })
        .resolves({ InstanceTypes: [{ VCpuInfo: { DefaultCores: 1, DefaultThreadsPerCore: 2 } }] });

      // Act
      const response = await callRoutes(routes, PATH);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        data: {
          imageId: IMAGE_ID,
          stopProtection: true,
          subnetId: SUBNET_ID,
          securityGroupIds: [GROUP_ID],
          associatePublicIpAddress: true,
          availabilityZone: null,
          placementGroupName: null,
          cpuOptions: null,
          networkInterfaces: [
            {
              networkInterfaceId: null,
              privateIpAddress: null,
              secondaryPrivateIpAddressCount: 1,
            },
          ],
          tagSpecifications: [
            { resourceType: 'instance', tags: [{ key: 'Name', value: 'web-1' }] },
          ],
        },
      });
    });

    it('should copy only the target of a Capacity Reservation', async () => {
      // Arrange
      ec2Mock.on(GetLaunchTemplateDataCommand).resolves({
        LaunchTemplateData: {
          CapacityReservationSpecification: {
            CapacityReservationPreference: 'open',
            CapacityReservationTarget: { CapacityReservationId: 'cr-0a' },
          },
        },
      });

      // Act
      const response = await callRoutes(routes, PATH);

      // Assert
      expect(response.body).toMatchObject({
        data: { capacityReservationPreference: null, capacityReservationId: 'cr-0a' },
      });
    });

    it('should keep CPU options that differ from those of the instance type', async () => {
      ec2Mock.on(GetLaunchTemplateDataCommand).resolves({
        LaunchTemplateData: {
          InstanceType: 't3.micro',
          CpuOptions: { CoreCount: 1, ThreadsPerCore: 1 },
        },
      });
      ec2Mock
        .on(DescribeInstanceTypesCommand)
        .resolves({ InstanceTypes: [{ VCpuInfo: { DefaultCores: 1, DefaultThreadsPerCore: 2 } }] });

      const response = await callRoutes(routes, PATH);

      expect(response.body).toMatchObject({
        data: { cpuOptions: { coreCount: 1, threadsPerCore: 1 } },
      });
    });

    it('should answer 404 for an instance that does not exist', async () => {
      ec2Mock.on(GetLaunchTemplateDataCommand).rejects(
        new EC2ServiceException({
          name: 'InvalidInstanceID.NotFound',
          message: "The instance ID 'i-0a' does not exist",
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      expect((await callRoutes(routes, PATH)).status).toBe(404);
    });
  });

  describe('POST /', () => {
    it('should write a subnet as network interface 0 and tag the template', async () => {
      // Arrange
      ec2Mock.on(CreateLaunchTemplateCommand).resolves({ LaunchTemplate: TEMPLATE });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: TEMPLATE_NAME,
        versionDescription: 'web servers',
        data: {
          imageId: IMAGE_ID,
          subnetId: SUBNET_ID,
          securityGroupIds: [GROUP_ID],
          rootVolume: { deviceName: '/dev/xvda', sizeGiB: 12, volumeType: 'gp3', encrypted: true },
          metadataOptions: { httpTokens: 'required' },
          monitoring: true,
        },
        tags: [{ key: 'team', value: 'web' }],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(ec2Mock.commandCalls(CreateLaunchTemplateCommand)[0]?.args[0].input).toEqual({
        LaunchTemplateName: TEMPLATE_NAME,
        VersionDescription: 'web servers',
        LaunchTemplateData: {
          ImageId: IMAGE_ID,
          BlockDeviceMappings: [
            {
              DeviceName: '/dev/xvda',
              Ebs: {
                VolumeSize: 12,
                VolumeType: 'gp3',
                Iops: undefined,
                Throughput: undefined,
                Encrypted: true,
                DeleteOnTermination: undefined,
              },
            },
          ],
          MetadataOptions: {
            HttpEndpoint: undefined,
            HttpTokens: 'required',
            HttpPutResponseHopLimit: undefined,
            InstanceMetadataTags: undefined,
          },
          Monitoring: { Enabled: true },
          NetworkInterfaces: [
            {
              DeviceIndex: 0,
              SubnetId: SUBNET_ID,
              Groups: [GROUP_ID],
              AssociatePublicIpAddress: undefined,
              DeleteOnTermination: true,
            },
          ],
        },
        TagSpecifications: [
          { ResourceType: 'launch-template', Tags: [{ Key: 'team', Value: 'web' }] },
        ],
      });
    });

    it('should write the settings of Advanced details', async () => {
      // Arrange
      ec2Mock.on(CreateLaunchTemplateCommand).resolves({ LaunchTemplate: TEMPLATE });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: TEMPLATE_NAME,
        data: { ...ADVANCED_SETTINGS, cpuCredits: 'standard' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(
        ec2Mock.commandCalls(CreateLaunchTemplateCommand)[0]?.args[0].input.LaunchTemplateData,
      ).toEqual({ ...ADVANCED_DATA, CreditSpecification: { CpuCredits: 'standard' } });
    });

    it('should write the Capacity Reservation and its purchasing option', async () => {
      // Arrange
      ec2Mock.on(CreateLaunchTemplateCommand).resolves({ LaunchTemplate: TEMPLATE });
      const create = (data: object) =>
        callRoutes(routes, '/', 'POST', { launchTemplateName: TEMPLATE_NAME, data });

      // Act
      await create({
        reservedMarket: 'capacity-block',
        capacityReservation: { capacityReservationId: 'cr-0a' },
      });
      await create({ capacityReservation: { preference: 'none' } });

      // Assert
      expect(
        ec2Mock
          .commandCalls(CreateLaunchTemplateCommand)
          .map((call) => call.args[0].input.LaunchTemplateData),
      ).toEqual([
        {
          InstanceMarketOptions: { MarketType: 'capacity-block' },
          CapacityReservationSpecification: {
            CapacityReservationTarget: { CapacityReservationId: 'cr-0a' },
          },
        },
        { CapacityReservationSpecification: { CapacityReservationPreference: 'none' } },
      ]);
    });

    it('should refuse a core count without the threads per core', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: TEMPLATE_NAME,
        data: { cpuOptions: { coreCount: 1 } },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(CreateLaunchTemplateCommand)).toHaveLength(0);
    });

    it('should create the launch-wizard group, add it to the template and keep it', async () => {
      // Arrange
      ec2Mock.on(CreateSecurityGroupCommand).resolves({ GroupId: NEW_GROUP_ID });
      ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({ Return: true });
      ec2Mock.on(CreateLaunchTemplateCommand).resolves({ LaunchTemplate: TEMPLATE });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: TEMPLATE_NAME,
        data: { instanceType: 't3.micro' },
        createSecurityGroup: WIZARD_GROUP,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(ec2Mock.commandCalls(CreateSecurityGroupCommand)[0]?.args[0].input).toEqual({
        GroupName: 'launch-wizard-1',
        Description: WIZARD_GROUP.description,
        VpcId: VPC_ID,
      });
      expect(
        ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)[0]?.args[0].input.IpPermissions,
      ).toEqual([
        { IpProtocol: 'tcp', FromPort: 22, ToPort: 22, IpRanges: [{ CidrIp: '0.0.0.0/0' }] },
      ]);
      expect(
        ec2Mock.commandCalls(CreateLaunchTemplateCommand)[0]?.args[0].input.LaunchTemplateData,
      ).toEqual({ InstanceType: 't3.micro', SecurityGroupIds: [NEW_GROUP_ID] });
      expect(ec2Mock.commandCalls(DeleteSecurityGroupCommand)).toHaveLength(0);
    });

    it('should delete the group it created when the template name is taken', async () => {
      // Arrange
      ec2Mock.on(CreateSecurityGroupCommand).resolves({ GroupId: NEW_GROUP_ID });
      ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({ Return: true });
      ec2Mock
        .on(CreateLaunchTemplateCommand)
        .rejects(
          serviceError(
            'InvalidLaunchTemplateName.AlreadyExistsException',
            'Launch template name already in use.',
          ),
        );
      ec2Mock.on(DeleteSecurityGroupCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: TEMPLATE_NAME,
        data: { instanceType: 't3.micro' },
        createSecurityGroup: WIZARD_GROUP,
      });

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'InvalidLaunchTemplateName.AlreadyExistsException',
            message: 'Launch template name already in use.',
          },
        },
      });
      expect(ec2Mock.commandCalls(DeleteSecurityGroupCommand)[0]?.args[0].input).toEqual({
        GroupId: NEW_GROUP_ID,
      });
    });

    it('should refuse empty data before calling the emulator', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: TEMPLATE_NAME,
        data: {},
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'MalformedInput',
            message: 'Include at least one setting in the launch template.',
          },
        },
      });
      expect(ec2Mock.commandCalls(CreateLaunchTemplateCommand)).toHaveLength(0);
    });

    it('should refuse a name with spaces', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        launchTemplateName: 'web servers',
        data: { instanceType: 't3.micro' },
      });

      // Assert
      expect(response.status).toBe(400);
      expect((response.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /:launchTemplateId/versions', () => {
    it('should create a version with all the data of its source and the changed settings', async () => {
      // Arrange
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
        LaunchTemplateVersions: [
          {
            LaunchTemplateId: TEMPLATE_ID,
            VersionNumber: 1,
            LaunchTemplateData: {
              InstanceType: 't3.micro',
              ImageId: IMAGE_ID,
              KeyName: 'deploy',
              KernelId: 'aki-0a',
            },
          },
        ],
      });
      ec2Mock.on(CreateLaunchTemplateVersionCommand).resolves({
        LaunchTemplateVersion: {
          LaunchTemplateId: TEMPLATE_ID,
          LaunchTemplateName: TEMPLATE_NAME,
          VersionNumber: 3,
          VersionDescription: 'bigger',
          DefaultVersion: false,
          LaunchTemplateData: { InstanceType: 't3.small', ImageId: IMAGE_ID },
        },
      });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}/versions`, 'POST', {
        versionDescription: 'bigger',
        source: {
          launchTemplateId: TEMPLATE_ID,
          version: '1',
          settings: { instanceType: 't3.micro', imageId: IMAGE_ID, keyName: 'deploy' },
        },
        data: { instanceType: 't3.small', imageId: IMAGE_ID },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        launchTemplateVersion: {
          versionNumber: 3,
          versionDescription: 'bigger',
          data: { instanceType: 't3.small', imageId: IMAGE_ID },
        },
      });
      expect(ec2Mock.commandCalls(CreateLaunchTemplateVersionCommand)[0]?.args[0].input).toEqual({
        LaunchTemplateId: TEMPLATE_ID,
        VersionDescription: 'bigger',
        LaunchTemplateData: {
          InstanceType: 't3.small',
          ImageId: IMAGE_ID,
          KernelId: 'aki-0a',
        },
      });
      expect(ec2Mock.commandCalls(DescribeLaunchTemplateVersionsCommand)[0]?.args[0].input).toEqual(
        {
          LaunchTemplateId: TEMPLATE_ID,
          Versions: ['1'],
        },
      );
    });
  });

  describe('PUT /:launchTemplateId/default-version', () => {
    it('should set the default version', async () => {
      // Arrange
      ec2Mock.on(ModifyLaunchTemplateCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}/default-version`, 'PUT', {
        versionNumber: 2,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyLaunchTemplateCommand)[0]?.args[0].input).toEqual({
        LaunchTemplateId: TEMPLATE_ID,
        DefaultVersion: '2',
      });
    });
  });

  describe('DELETE /:launchTemplateId/versions/:versionNumber', () => {
    it('should delete one version', async () => {
      // Arrange
      ec2Mock.on(DeleteLaunchTemplateVersionsCommand).resolves({
        SuccessfullyDeletedLaunchTemplateVersions: [
          { LaunchTemplateId: TEMPLATE_ID, VersionNumber: 2 },
        ],
        UnsuccessfullyDeletedLaunchTemplateVersions: [],
      });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}/versions/2`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DeleteLaunchTemplateVersionsCommand)[0]?.args[0].input).toEqual({
        LaunchTemplateId: TEMPLATE_ID,
        Versions: ['2'],
      });
    });

    it('should answer 400 with the reason when EC2 refuses the version', async () => {
      // Arrange
      ec2Mock.on(DeleteLaunchTemplateVersionsCommand).resolves({
        SuccessfullyDeletedLaunchTemplateVersions: [],
        UnsuccessfullyDeletedLaunchTemplateVersions: [
          {
            LaunchTemplateId: TEMPLATE_ID,
            VersionNumber: 1,
            ResponseError: {
              Code: 'launchTemplateVersionDoesNotExist',
              Message: 'The version does not exist.',
            },
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}/versions/1`, 'DELETE');

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'launchTemplateVersionDoesNotExist',
            message: 'The version does not exist.',
          },
        },
      });
    });
  });

  describe('DELETE /:launchTemplateId', () => {
    it('should delete the template', async () => {
      // Arrange
      ec2Mock.on(DeleteLaunchTemplateCommand).resolves({ LaunchTemplate: TEMPLATE });

      // Act
      const response = await callRoutes(routes, `/${TEMPLATE_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DeleteLaunchTemplateCommand)[0]?.args[0].input).toEqual({
        LaunchTemplateId: TEMPLATE_ID,
      });
    });

    it('should refuse an ID that is not a launch template ID', async () => {
      // Act
      const response = await callRoutes(routes, '/web-servers', 'DELETE');

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(DeleteLaunchTemplateCommand)).toHaveLength(0);
    });
  });
});
