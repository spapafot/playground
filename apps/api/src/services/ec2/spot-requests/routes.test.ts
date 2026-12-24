import {
  CancelSpotFleetRequestsCommand,
  CancelSpotInstanceRequestsCommand,
  DescribeInstancesCommand,
  DescribeRegionsCommand,
  DescribeSpotFleetInstancesCommand,
  DescribeSpotFleetRequestHistoryCommand,
  DescribeSpotFleetRequestsCommand,
  DescribeSpotInstanceRequestsCommand,
  DescribeSpotPriceHistoryCommand,
  DescribeVolumesCommand,
  EC2Client,
  EC2ServiceException,
  GetSpotPlacementScoresCommand,
  ModifyInstanceAttributeCommand,
  ModifySpotFleetRequestCommand,
  RequestSpotFleetCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolesCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSpotRequestsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const iamMock = mockClient(IAMClient);
const routes = createSpotRequestsRoutes(createTestContext());

const FLEET_ID = 'sfr-00000000-0000-0000-0000-00000000000a';
const SPOT_ID = 'sir-0000000000000000a';
const INSTANCE_ID = 'i-0000000000000000a';
const TEMPLATE_ID = 'lt-0000000000000000a';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/fleet';
const DEFAULT_ROLE = 'aws-ec2-spot-fleet-tagging-role';
const CREATED = new Date('2026-11-14T10:00:00.000Z');

const FLEET_INPUT = {
  launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '2' },
  pools: [
    { instanceType: 'm5.large', subnetId: 'subnet-0a', weight: 2 },
    { instanceType: 'c5.large' },
  ],
  targetCapacity: 4,
  maintain: true,
  allocationStrategy: 'priceCapacityOptimized',
  iamFleetRole: ROLE_ARN,
  validUntil: '2027-01-01T00:00:00.000Z',
  terminateOnExpiry: true,
  maxTotalPrice: '0.5',
  tags: [{ key: 'Name', value: 'web' }],
};

function trust(service: string): string {
  return encodeURIComponent(
    JSON.stringify({ Statement: [{ Effect: 'Allow', Principal: { Service: service } }] }),
  );
}

function iamError(name: string): Error {
  return Object.assign(new Error(name), { name, $metadata: { httpStatusCode: 404 } });
}

function ec2Error(name: string): EC2ServiceException {
  return new EC2ServiceException({
    name,
    message: name,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

function fleetConfig() {
  return ec2Mock.commandCalls(RequestSpotFleetCommand)[0]?.args[0].input.SpotFleetRequestConfig;
}

beforeEach(() => {
  ec2Mock.reset();
  iamMock.reset();
  ec2Mock.on(DescribeVolumesCommand).resolves({});
});

describe('Spot requests', () => {
  it('should list fleets and instance requests in one shape', async () => {
    // Arrange
    ec2Mock.on(DescribeSpotFleetRequestsCommand).resolves({
      SpotFleetRequestConfigs: [
        {
          SpotFleetRequestId: FLEET_ID,
          SpotFleetRequestState: 'active',
          ActivityStatus: 'fulfilled',
          CreateTime: CREATED,
          Tags: [{ Key: 'Name', Value: 'web' }],
          SpotFleetRequestConfig: {
            IamFleetRole: ROLE_ARN,
            TargetCapacity: 4,
            FulfilledCapacity: 3,
            Type: 'maintain',
            AllocationStrategy: 'diversified',
            LaunchTemplateConfigs: [
              {
                LaunchTemplateSpecification: { LaunchTemplateId: TEMPLATE_ID, Version: '2' },
                Overrides: [
                  { InstanceType: 'm5.large', SubnetId: 'subnet-0a' },
                  { InstanceType: 'm5.large', SubnetId: 'subnet-0b' },
                ],
              },
            ],
          },
        },
      ],
    });
    ec2Mock.on(DescribeSpotInstanceRequestsCommand).resolves({
      SpotInstanceRequests: [
        {
          SpotInstanceRequestId: SPOT_ID,
          State: 'open',
          Status: { Code: 'price-too-low', Message: 'Your Spot request price is too low.' },
          Type: 'one-time',
          SpotPrice: '0.001',
          LaunchSpecification: { InstanceType: 't3.micro' },
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, '/');

    // Assert
    const { spotRequests } = response.body as { spotRequests: unknown[] };
    expect(spotRequests).toEqual([
      expect.objectContaining({
        requestId: FLEET_ID,
        name: 'web',
        statusCode: 'fulfilled',
        instanceTypes: ['m5.large'],
        persistence: 'maintain',
        createdTime: CREATED.toISOString(),
        instance: null,
        fleet: expect.objectContaining({
          targetCapacity: 4,
          fulfilledCapacity: 3,
          launchTemplates: [{ launchTemplateId: TEMPLATE_ID, version: '2' }],
          subnetIds: ['subnet-0a', 'subnet-0b'],
        }),
      }),
      expect.objectContaining({
        requestId: SPOT_ID,
        statusMessage: 'Your Spot request price is too low.',
        instanceTypes: ['t3.micro'],
        fleet: null,
        instance: expect.objectContaining({ instanceId: null, maxPrice: '0.001' }),
      }),
    ]);
  });

  it('should read one request by the kind of its ID and answer 404 for a missing one', async () => {
    // Arrange
    ec2Mock
      .on(DescribeSpotFleetRequestsCommand)
      .rejects(ec2Error('InvalidSpotFleetRequestId.NotFound'));
    ec2Mock
      .on(DescribeSpotInstanceRequestsCommand, { SpotInstanceRequestIds: [SPOT_ID] })
      .resolves({
        SpotInstanceRequests: [{ SpotInstanceRequestId: SPOT_ID, State: 'active' }],
      });

    // Act
    const found = await callRoutes(routes, `/${SPOT_ID}`);
    const missing = await callRoutes(routes, `/${FLEET_ID}`);
    const malformed = await callRoutes(routes, '/nope');

    // Assert
    expect(found.body).toMatchObject({ spotRequest: { requestId: SPOT_ID, state: 'active' } });
    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
  });

  it('should list the instances of a fleet and its history, the newest event first', async () => {
    // Arrange
    ec2Mock
      .on(DescribeSpotFleetInstancesCommand)
      .resolvesOnce({ ActiveInstances: [{ InstanceId: INSTANCE_ID }], NextToken: 'more' })
      .resolves({ ActiveInstances: [{ InstanceId: 'i-0b' }] });
    ec2Mock.on(DescribeSpotFleetRequestHistoryCommand).resolves({
      HistoryRecords: [
        { EventType: 'fleetRequestChange', EventInformation: { EventSubType: 'submitted' } },
        {
          EventType: 'instanceChange',
          EventInformation: { EventSubType: 'launched', InstanceId: INSTANCE_ID },
        },
      ],
    });

    // Act
    const instances = await callRoutes(routes, `/fleets/${FLEET_ID}/instances`);
    const history = await callRoutes(routes, `/fleets/${FLEET_ID}/history`);

    // Assert
    expect(instances.body).toMatchObject({
      instances: [{ instanceId: INSTANCE_ID }, { instanceId: 'i-0b' }],
    });
    expect(history.body).toMatchObject({
      events: [
        { eventSubType: 'launched', instanceId: INSTANCE_ID },
        { eventSubType: 'submitted', instanceId: null },
      ],
    });
  });

  it.each([
    [{ targetCapacity: 2 }, { TargetCapacity: 2 }],
    [{ terminateExcess: false }, { ExcessCapacityTerminationPolicy: 'noTermination' }],
  ])('should send only %j of a fleet change', async (change, expected) => {
    // Arrange
    ec2Mock.on(ModifySpotFleetRequestCommand).resolves({ Return: true });

    // Act
    await callRoutes(routes, `/fleets/${FLEET_ID}/target-capacity`, 'PUT', change);

    // Assert
    expect(ec2Mock.commandCalls(ModifySpotFleetRequestCommand)[0]?.args[0].input).toEqual({
      SpotFleetRequestId: FLEET_ID,
      ...expected,
    });
  });

  it('should refuse a fleet change without a setting', async () => {
    // Act
    const response = await callRoutes(routes, `/fleets/${FLEET_ID}/target-capacity`, 'PUT', {});

    // Assert
    expect(response.status).toBe(400);
  });

  it.each([
    [true, 'default'],
    [false, 'noTermination'],
  ])('should scale a fleet with terminateExcess %s', async (terminateExcess, policy) => {
    // Arrange
    ec2Mock.on(ModifySpotFleetRequestCommand).resolves({ Return: true });

    // Act
    const response = await callRoutes(routes, `/fleets/${FLEET_ID}/target-capacity`, 'PUT', {
      targetCapacity: 1,
      terminateExcess,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifySpotFleetRequestCommand)[0]?.args[0].input).toEqual({
      SpotFleetRequestId: FLEET_ID,
      TargetCapacity: 1,
      ExcessCapacityTerminationPolicy: policy,
    });
  });

  it('should cancel both kinds and terminate the instance of an instance request', async () => {
    // Arrange
    ec2Mock.on(DescribeSpotFleetInstancesCommand).resolves({});
    ec2Mock.on(CancelSpotFleetRequestsCommand).resolves({});
    ec2Mock.on(CancelSpotInstanceRequestsCommand).resolves({});
    ec2Mock.on(TerminateInstancesCommand).resolves({});
    ec2Mock.on(DescribeSpotInstanceRequestsCommand).resolves({
      SpotInstanceRequests: [{ SpotInstanceRequestId: SPOT_ID, InstanceId: INSTANCE_ID }],
    });

    // Act
    const response = await callRoutes(routes, '/cancel', 'POST', {
      requestIds: [FLEET_ID, SPOT_ID],
      terminateInstances: true,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(CancelSpotFleetRequestsCommand)[0]?.args[0].input).toEqual({
      SpotFleetRequestIds: [FLEET_ID],
      TerminateInstances: true,
    });
    expect(ec2Mock.commandCalls(CancelSpotInstanceRequestsCommand)[0]?.args[0].input).toEqual({
      SpotInstanceRequestIds: [SPOT_ID],
    });
    expect(ec2Mock.commandCalls(TerminateInstancesCommand)[0]?.args[0].input).toEqual({
      InstanceIds: [INSTANCE_ID],
    });
  });

  describe('fleets with a Multi-Attach volume that an instance outside them uses', () => {
    const REFUSED_FLEET_ID = 'sfr-00000000-0000-0000-0000-00000000000b';
    const REFUSED_INSTANCE_ID = 'i-0000000000000000b';
    const OUTSIDE_ID = 'i-0000000000000000f';
    const DEVICE = '/dev/sdf';

    /** The changes of DeleteOnTermination, and the cancelled fleets in between, in call order. */
    function listSteps(): unknown[] {
      return ec2Mock.calls().flatMap(({ args: [command] }): unknown[] => {
        if (command instanceof ModifyInstanceAttributeCommand) {
          const { InstanceId, BlockDeviceMappings } = command.input;
          return [[InstanceId, BlockDeviceMappings?.[0]?.Ebs?.DeleteOnTermination]];
        }
        const isCancel = command instanceof CancelSpotFleetRequestsCommand;
        return isCancel ? [command.input.SpotFleetRequestIds] : [];
      });
    }

    beforeEach(() => {
      for (const [fleetId, instanceId] of [
        [FLEET_ID, INSTANCE_ID],
        [REFUSED_FLEET_ID, REFUSED_INSTANCE_ID],
      ]) {
        ec2Mock
          .on(DescribeSpotFleetInstancesCommand, { SpotFleetRequestId: fleetId })
          .resolves({ ActiveInstances: [{ InstanceId: instanceId }] });
      }
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [
          {
            VolumeId: 'vol-0000000000000000f',
            Attachments: [INSTANCE_ID, REFUSED_INSTANCE_ID, OUTSIDE_ID].map((instanceId) => ({
              InstanceId: instanceId,
              Device: DEVICE,
              DeleteOnTermination: true,
            })),
          },
        ],
      });
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [{ Instances: [{ InstanceId: OUTSIDE_ID, State: { Name: 'running' } }] }],
      });
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});
      ec2Mock.on(CancelSpotFleetRequestsCommand).resolves({});
    });

    it('should keep the volume when the instances end with the fleet', async () => {
      // Act
      const response = await callRoutes(routes, '/cancel', 'POST', {
        requestIds: [FLEET_ID],
        terminateInstances: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(listSteps()).toEqual([[INSTANCE_ID, false], [FLEET_ID]]);
    });

    it('should change nothing on instances that keep running', async () => {
      // Act
      const response = await callRoutes(routes, '/cancel', 'POST', {
        requestIds: [FLEET_ID],
        terminateInstances: false,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(listSteps()).toEqual([[FLEET_ID]]);
    });

    it('should restore the setting only for the fleet that was not cancelled', async () => {
      // Arrange
      ec2Mock
        .on(CancelSpotFleetRequestsCommand, { SpotFleetRequestIds: [REFUSED_FLEET_ID] })
        .resolves({
          UnsuccessfulFleetRequests: [
            {
              SpotFleetRequestId: REFUSED_FLEET_ID,
              Error: { Code: 'unexpectedError', Message: 'Try again.' },
            },
          ],
        });

      // Act
      const response = await callRoutes(routes, '/cancel', 'POST', {
        requestIds: [FLEET_ID, REFUSED_FLEET_ID],
        terminateInstances: true,
      });

      // Assert
      expect(response.body).toMatchObject({ error: { message: 'Try again.' } });
      expect(listSteps()).toEqual([
        [INSTANCE_ID, false],
        [FLEET_ID],
        [REFUSED_INSTANCE_ID, false],
        [REFUSED_FLEET_ID],
        [REFUSED_INSTANCE_ID, true],
      ]);
    });
  });

  it('should say that the requests are cancelled when their instances cannot be ended', async () => {
    // Arrange
    ec2Mock.on(CancelSpotInstanceRequestsCommand).resolves({});
    ec2Mock.on(TerminateInstancesCommand).rejects(ec2Error('InvalidInstanceID.NotFound'));
    ec2Mock.on(DescribeSpotInstanceRequestsCommand).resolves({
      SpotInstanceRequests: [{ SpotInstanceRequestId: SPOT_ID, InstanceId: INSTANCE_ID }],
    });

    // Act
    const { body } = await callRoutes(routes, '/cancel', 'POST', {
      requestIds: [SPOT_ID],
      terminateInstances: true,
    });

    // Assert
    expect(body).toMatchObject({
      error: {
        code: 'InvalidInstanceID.NotFound',
        message: expect.stringMatching(
          new RegExp(`^The Spot requests were cancelled, but not all .* ${INSTANCE_ID}`),
        ) as string,
      },
    });
  });

  it('should keep the instances when asked to, and report a fleet that stays', async () => {
    // Arrange
    ec2Mock.on(CancelSpotInstanceRequestsCommand).resolves({});
    ec2Mock.on(CancelSpotFleetRequestsCommand).resolves({
      UnsuccessfulFleetRequests: [
        {
          SpotFleetRequestId: FLEET_ID,
          Error: { Code: 'fleetRequestNotInCancellableState', Message: 'Already cancelled.' },
        },
      ],
    });

    // Act
    const kept = await callRoutes(routes, '/cancel', 'POST', {
      requestIds: [SPOT_ID],
      terminateInstances: false,
    });
    const refused = await callRoutes(routes, '/cancel', 'POST', {
      requestIds: [FLEET_ID],
      terminateInstances: false,
    });

    // Assert
    expect(kept.status).toBe(204);
    expect(ec2Mock.commandCalls(TerminateInstancesCommand)).toHaveLength(0);
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ error: { message: 'Already cancelled.' } });
  });
});

describe('Spot Fleet creation', () => {
  it('should send a template with one override per pool', async () => {
    // Arrange
    ec2Mock.on(RequestSpotFleetCommand).resolves({ SpotFleetRequestId: FLEET_ID });

    // Act
    const response = await callRoutes(routes, '/fleets', 'POST', FLEET_INPUT);

    // Assert
    expect(response).toEqual({ status: 201, body: { requestId: FLEET_ID } });
    expect(fleetConfig()).toMatchObject({
      IamFleetRole: ROLE_ARN,
      TargetCapacity: 4,
      Type: 'maintain',
      AllocationStrategy: 'priceCapacityOptimized',
      ValidUntil: new Date('2027-01-01T00:00:00.000Z'),
      TerminateInstancesWithExpiration: true,
      SpotMaxTotalPrice: '0.5',
      TagSpecifications: [
        { ResourceType: 'spot-fleet-request', Tags: [{ Key: 'Name', Value: 'web' }] },
      ],
      LaunchTemplateConfigs: [
        {
          LaunchTemplateSpecification: { LaunchTemplateId: TEMPLATE_ID, Version: '2' },
          Overrides: [
            { InstanceType: 'm5.large', SubnetId: 'subnet-0a', WeightedCapacity: 2 },
            { InstanceType: 'c5.large' },
          ],
        },
      ],
    });
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should send launch parameters once per pool, and refuse a pool without a type', async () => {
    // Arrange
    ec2Mock.on(RequestSpotFleetCommand).resolves({ SpotFleetRequestId: FLEET_ID });
    const input = {
      ...FLEET_INPUT,
      launchTemplate: undefined,
      launchParameters: {
        imageId: 'ami-0a',
        keyName: 'deploy',
        securityGroupIds: ['sg-0a'],
        ebsOptimized: true,
        detailedMonitoring: false,
        userData: 'IyEvYmluL3No',
      },
      maintain: false,
    };

    // Act
    const created = await callRoutes(routes, '/fleets', 'POST', input);
    const refused = await callRoutes(routes, '/fleets', 'POST', { ...input, pools: [{}] });
    const both = await callRoutes(routes, '/fleets', 'POST', {
      ...input,
      launchTemplate: FLEET_INPUT.launchTemplate,
    });

    // Assert
    expect(created.status).toBe(201);
    expect(fleetConfig()?.Type).toBe('request');
    expect(fleetConfig()?.LaunchTemplateConfigs).toBeUndefined();
    expect(fleetConfig()?.LaunchSpecifications).toEqual([
      {
        ImageId: 'ami-0a',
        InstanceType: 'm5.large',
        SubnetId: 'subnet-0a',
        WeightedCapacity: 2,
        KeyName: 'deploy',
        SecurityGroups: [{ GroupId: 'sg-0a' }],
        EbsOptimized: true,
        Monitoring: { Enabled: false },
        UserData: 'IyEvYmluL3No',
      },
      expect.objectContaining({ ImageId: 'ami-0a', InstanceType: 'c5.large' }),
    ]);
    expect([refused.status, both.status]).toEqual([400, 400]);
  });

  it('should answer the config of a fleet without requesting it', async () => {
    const response = await callRoutes(routes, '/fleets/config', 'POST', {
      ...FLEET_INPUT,
      iamFleetRole: undefined,
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      config: {
        IamFleetRole: 'arn:aws:iam::000000000000:role/aws-ec2-spot-fleet-tagging-role',
        TargetCapacity: 4,
        ValidUntil: '2027-01-01T00:00:00.000Z',
      },
    });
    expect(ec2Mock.calls()).toHaveLength(0);
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should list only the roles that Spot Fleet can assume', async () => {
    // Arrange
    iamMock.on(ListRolesCommand).resolves({
      Roles: [role('fleet', 'spotfleet.amazonaws.com'), role('lambda', 'lambda.amazonaws.com')],
    });

    // Act
    const response = await callRoutes(routes, '/fleet-roles');

    // Assert
    expect(response.body).toEqual({ roles: [{ name: 'fleet', arn: ROLE_ARN }] });
  });

  it('should make the default role for a first fleet', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).rejects(iamError('NoSuchEntityException'));
    iamMock.on(CreateRoleCommand).resolves({ Role: role(DEFAULT_ROLE, 'spotfleet.amazonaws.com') });
    iamMock.on(AttachRolePolicyCommand).resolves({});
    ec2Mock.on(RequestSpotFleetCommand).resolves({ SpotFleetRequestId: FLEET_ID });

    // Act
    const response = await callRoutes(routes, '/fleets', 'POST', {
      ...FLEET_INPUT,
      iamFleetRole: undefined,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(iamMock.commandCalls(AttachRolePolicyCommand)[0]?.args[0].input).toEqual({
      RoleName: DEFAULT_ROLE,
      PolicyArn: 'arn:aws:iam::aws:policy/service-role/AmazonEC2SpotFleetTaggingRole',
    });
    expect(fleetConfig()?.IamFleetRole).toBe(ROLE_ARN);
  });

  it('should delete the new default role when its policy cannot be attached', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).rejects(iamError('NoSuchEntityException'));
    iamMock.on(CreateRoleCommand).resolves({ Role: role(DEFAULT_ROLE, 'spotfleet.amazonaws.com') });
    iamMock.on(AttachRolePolicyCommand).rejects(iamError('ServiceFailureException'));
    iamMock.on(DeleteRoleCommand).resolves({});

    // Act
    await callRoutes(routes, '/fleets', 'POST', { ...FLEET_INPUT, iamFleetRole: undefined });

    // Assert
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: DEFAULT_ROLE,
    });
    expect(iamMock.commandCalls(DetachRolePolicyCommand)).toHaveLength(0);
  });

  it('should take the default role away again when the fleet is refused', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).rejects(iamError('NoSuchEntityException'));
    iamMock.on(CreateRoleCommand).resolves({ Role: role(DEFAULT_ROLE, 'spotfleet.amazonaws.com') });
    iamMock.on(AttachRolePolicyCommand).resolves({});
    iamMock.on(DetachRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});
    ec2Mock.on(RequestSpotFleetCommand).rejects(ec2Error('InvalidParameterValue'));

    // Act
    const response = await callRoutes(routes, '/fleets', 'POST', {
      ...FLEET_INPUT,
      iamFleetRole: undefined,
    });

    // Assert
    expect(response.body).toMatchObject({ error: { code: 'InvalidParameterValue' } });
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: DEFAULT_ROLE,
    });
  });

  it('should say why an existing default role does not work for a fleet', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).resolves({ Role: role(DEFAULT_ROLE, 'ec2.amazonaws.com') });

    // Act
    const response = await callRoutes(routes, '/fleets', 'POST', {
      ...FLEET_INPUT,
      iamFleetRole: undefined,
    });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: {
          message: expect.stringMatching(
            new RegExp(`^Spot Fleet cannot assume the existing role ${DEFAULT_ROLE}\\.`),
          ) as string,
        },
      },
    });
    expect(ec2Mock.commandCalls(RequestSpotFleetCommand)).toHaveLength(0);
  });

  it('should use an existing default role again', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).resolves({ Role: role(DEFAULT_ROLE, 'spotfleet.amazonaws.com') });
    ec2Mock.on(RequestSpotFleetCommand).resolves({ SpotFleetRequestId: FLEET_ID });

    // Act
    await callRoutes(routes, '/fleets', 'POST', { ...FLEET_INPUT, iamFleetRole: undefined });

    // Assert
    expect(fleetConfig()?.IamFleetRole).toBe(ROLE_ARN);
    expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
  });
});

describe('Spot prices and placement', () => {
  it('should read the prices of one type and platform', async () => {
    // Arrange
    ec2Mock.on(DescribeSpotPriceHistoryCommand).resolves({
      SpotPriceHistory: [
        { AvailabilityZone: 'us-east-1a', Timestamp: CREATED, SpotPrice: '0.055800' },
      ],
    });

    // Act
    const response = await callRoutes(
      routes,
      '/price-history?instanceType=m5.large&platform=Windows&days=7',
    );

    // Assert
    expect(response.body).toEqual({
      prices: [{ availabilityZone: 'us-east-1a', timestamp: CREATED.toISOString(), price: 0.0558 }],
    });
    expect(ec2Mock.commandCalls(DescribeSpotPriceHistoryCommand)[0]?.args[0].input).toMatchObject({
      InstanceTypes: ['m5.large'],
      ProductDescriptions: ['Windows'],
    });
  });

  it('should list the Regions and answer the placement scores, the best first', async () => {
    // Arrange
    ec2Mock.on(DescribeRegionsCommand).resolves({
      Regions: [{ RegionName: 'us-east-1' }, { RegionName: 'eu-west-1' }],
    });
    ec2Mock.on(GetSpotPlacementScoresCommand).resolves({
      SpotPlacementScores: [
        { Region: 'us-east-1', AvailabilityZoneId: 'use1-az1', Score: 3 },
        { Region: 'us-east-1', AvailabilityZoneId: 'use1-az2', Score: 9 },
      ],
    });

    // Act
    const regions = await callRoutes(routes, '/regions');
    const scores = await callRoutes(routes, '/placement-scores', 'POST', {
      targetCapacity: 8,
      inVcpus: true,
      instanceTypes: ['m5.large'],
      regions: ['us-east-1'],
      perZone: true,
    });

    // Assert
    expect(regions.body).toEqual({ regions: ['eu-west-1', 'us-east-1'] });
    expect(scores.body).toEqual({
      scores: [
        { region: 'us-east-1', availabilityZoneId: 'use1-az2', score: 9 },
        { region: 'us-east-1', availabilityZoneId: 'use1-az1', score: 3 },
      ],
    });
    expect(ec2Mock.commandCalls(GetSpotPlacementScoresCommand)[0]?.args[0].input).toMatchObject({
      TargetCapacityUnitType: 'vcpu',
      SingleAvailabilityZone: true,
    });
  });
});

function role(name: string, service: string) {
  return {
    RoleName: name,
    Arn: ROLE_ARN,
    Path: '/',
    RoleId: 'AROA',
    CreateDate: CREATED,
    AssumeRolePolicyDocument: trust(service),
  };
}
