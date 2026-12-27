import {
  BedrockAgentCoreControlClient,
  CreateCapacityProviderCommand,
  DeleteCapacityProviderCommand,
  type Ec2Configuration,
  type GetCapacityProviderCommandOutput,
  GetCapacityProviderCommand,
  ListAgentRuntimeVersionsByCapacityProviderCommand,
  type LaunchParameters,
  ListCapacityProvidersCommand,
  UpdateCapacityProviderCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createCapacityProviderRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createCapacityProviderRoutes(createTestAgentCoreContext()));

const PROVIDERS = '/capacity-providers';
const ID = 'lc_gpu-abcdefghij';
const PROVIDER = `${PROVIDERS}/${ID}`;
const ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/${ID}`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-operator';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');
const UPDATED_AT = new Date('2026-12-21T10:00:00Z');

const SUMMARY = {
  capacityProviderId: ID,
  capacityProviderArn: ARN,
  name: 'lc_gpu',
  status: 'READY' as const,
  lastUpdatedAt: UPDATED_AT,
};
const SUMMARY_DTO = {
  id: ID,
  arn: ARN,
  name: 'lc_gpu',
  status: 'READY',
  updatedAt: UPDATED_AT.toISOString(),
};
const EC2: Ec2Configuration = {
  launchTemplateSource: {
    launchParameters: {
      operatingSystem: 'LINUX_X86_64',
      instanceRequirements: { allowedInstanceTypes: ['m5.large'] },
    },
  },
  vpcConfiguration: { subnets: ['subnet-1'], securityGroups: ['sg-1'] },
  volumes: [{ ebsConfiguration: { name: 'data', sizeGiB: 20, volumeType: 'gp3' } }],
  rootVolume: { volumeType: 'gp3', freeSpaceGiB: 30 },
  lifecycleConfiguration: { idleInstanceTimeout: 600, maxLifetime: 7200 },
};
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';
const PROFILE_ARN = 'arn:aws:iam::000000000000:instance-profile/lc-profile';
const RESERVATION_ID = 'cr-0123456789abcdef0';
const SNAPSHOT_ID = 'snap-0123456789abcdef0';
/** The launch settings without a field, which a duplicate gets as they are. */
const OTHER_LAUNCH_SETTINGS: LaunchParameters = {
  ...EC2.launchTemplateSource?.launchParameters,
  operatingSystem: 'LINUX_X86_64',
  instanceRequirements: { allowedInstanceTypes: ['m5.large'] },
  propagatedTags: { team: 'support' },
  cpuOptions: { nestedVirtualization: 'ENABLED' },
};
const EVERY_SETTING: Ec2Configuration = {
  ...EC2,
  launchTemplateSource: {
    launchParameters: {
      ...OTHER_LAUNCH_SETTINGS,
      monitoring: 'DETAILED',
      sshKeyName: 'lc-key',
      instanceProfileArn: PROFILE_ARN,
      capacityReservationSpecification: {
        capacityReservationPreference: 'capacity-reservations-only',
        capacityReservationTarget: { capacityReservationId: RESERVATION_ID },
      },
    },
  },
  volumes: [
    {
      ebsConfiguration: {
        name: 'data',
        sizeGiB: 20,
        volumeType: 'gp3',
        iops: 4000,
        throughput: 300,
        encrypted: true,
        kmsKeyId: KEY_ARN,
        snapshotId: SNAPSHOT_ID,
      },
    },
  ],
  rootVolume: { volumeType: 'io2', iops: 9000, freeSpaceGiB: 30, encrypted: false },
};
const INPUT = {
  name: 'lc_gpu',
  operatorRoleArn: ROLE_ARN,
  operatingSystem: 'LINUX_X86_64',
  instanceTypes: ['m5.large'],
  subnetIds: ['subnet-1'],
  securityGroupIds: ['sg-1'],
};

function provider(ec2Configuration = EC2): GetCapacityProviderCommandOutput {
  return {
    ...SUMMARY,
    description: 'For the shop',
    permissionsConfiguration: { capacityProviderOperatorRoleArn: ROLE_ARN },
    computeConfiguration: { ec2Configuration },
    createdAt: CREATED_AT,
    $metadata: {},
  };
}

function createdConfiguration() {
  const [call] = controlMock.commandCalls(CreateCapacityProviderCommand);
  return call?.args[0].input;
}

beforeEach(() => controlMock.reset());

describe('capacity provider routes', () => {
  it('should list the capacity providers of every page', async () => {
    // Arrange
    const second = { ...SUMMARY, capacityProviderId: 'lc_two-abcdefghij' };
    controlMock
      .on(ListCapacityProvidersCommand)
      .resolvesOnce({ capacityProviders: [SUMMARY], nextToken: 'more' })
      .resolvesOnce({ capacityProviders: [second] });

    // Act
    const { status, body } = await callRoute(routes, PROVIDERS);

    // Assert
    expect(status).toBe(200);
    expect(body).toEqual({
      capacityProviders: [SUMMARY_DTO, { ...SUMMARY_DTO, id: 'lc_two-abcdefghij' }],
    });
  });

  it('should answer every setting', async () => {
    controlMock.on(GetCapacityProviderCommand).resolves(provider(EVERY_SETTING));
    const { body } = await callRoute(routes, PROVIDER);
    expect(body).toEqual({
      capacityProvider: {
        ...SUMMARY_DTO,
        description: 'For the shop',
        statusReason: null,
        createdAt: CREATED_AT.toISOString(),
        operatorRoleArn: ROLE_ARN,
        operatingSystem: 'LINUX_X86_64',
        instanceTypes: ['m5.large'],
        subnetIds: ['subnet-1'],
        securityGroupIds: ['sg-1'],
        monitoring: 'DETAILED',
        keyPairName: 'lc-key',
        instanceProfileArn: PROFILE_ARN,
        capacityReservation: {
          preference: 'capacity-reservations-only',
          id: RESERVATION_ID,
          resourceGroupArn: null,
        },
        rootVolume: {
          freeSpaceGiB: 30,
          volumeType: 'io2',
          iops: 9000,
          throughput: null,
          encrypted: false,
          kmsKeyArn: null,
        },
        volumes: [
          {
            name: 'data',
            sizeGiB: 20,
            volumeType: 'gp3',
            iops: 4000,
            throughput: 300,
            encrypted: true,
            kmsKeyArn: KEY_ARN,
            snapshotId: SNAPSHOT_ID,
          },
        ],
        idleInstanceTimeoutSeconds: 600,
        maxLifetimeSeconds: 7200,
        otherLaunchSettings: {
          propagatedTags: { team: 'support' },
          cpuOptions: { nestedVirtualization: 'ENABLED' },
        },
      },
    });
  });

  it('should create one with the defaults of the service', async () => {
    // Arrange
    controlMock
      .on(CreateCapacityProviderCommand)
      .resolves({ ...SUMMARY, status: 'CREATING' as const });

    // Act
    const { status, body } = await callRoute(routes, PROVIDERS, 'POST', INPUT);

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({
      capacityProvider: { ...SUMMARY_DTO, status: 'CREATING', updatedAt: null },
    });
    expect(createdConfiguration()).toEqual({
      name: 'lc_gpu',
      permissionsConfiguration: { capacityProviderOperatorRoleArn: ROLE_ARN },
      computeConfiguration: {
        ec2Configuration: {
          launchTemplateSource: EC2.launchTemplateSource,
          vpcConfiguration: EC2.vpcConfiguration,
        },
      },
    });
  });

  it('should create one with every setting', async () => {
    // Arrange
    controlMock.on(CreateCapacityProviderCommand).resolves(SUMMARY);

    // Act
    const { status, body } = await callRoute(routes, PROVIDERS, 'POST', {
      ...INPUT,
      monitoring: 'DETAILED',
      keyPairName: 'lc-key',
      instanceProfileArn: PROFILE_ARN,
      capacityReservation: { preference: 'capacity-reservations-only', id: RESERVATION_ID },
      rootVolume: { volumeType: 'io2', iops: 9000, freeSpaceGiB: 30, encrypted: false },
      volumes: [
        {
          name: 'data',
          sizeGiB: 20,
          iops: 4000,
          throughput: 300,
          encrypted: true,
          kmsKeyArn: KEY_ARN,
          snapshotId: SNAPSHOT_ID,
        },
      ],
      idleInstanceTimeoutSeconds: 600,
      maxLifetimeSeconds: 7200,
      otherLaunchSettings: {
        propagatedTags: { team: 'support' },
        cpuOptions: { nestedVirtualization: 'ENABLED' },
      },
    });

    // Assert
    expect(status, JSON.stringify(body)).toBe(201);
    expect(createdConfiguration()?.computeConfiguration).toEqual({
      ec2Configuration: EVERY_SETTING,
    });
  });

  it.each([
    ['no instance type', { instanceTypes: [] }],
    ['a time below a minute', { idleInstanceTimeoutSeconds: 59 }],
    ['the alias of a KMS key', { rootVolume: { kmsKeyArn: 'alias/aws/ebs' } }],
    [
      'two volumes of one name',
      {
        volumes: [
          { name: 'data', sizeGiB: 1 },
          { name: 'data', sizeGiB: 2 },
        ],
      },
    ],
  ])('should refuse %s', async (_case, changes) => {
    const { status } = await callRoute(routes, PROVIDERS, 'POST', { ...INPUT, ...changes });
    expect(status).toBe(400);
    expect(createdConfiguration()).toBeUndefined();
  });

  it('should change the description that the page was opened with', async () => {
    // Arrange
    controlMock.on(GetCapacityProviderCommand).resolves(provider());
    controlMock.on(UpdateCapacityProviderCommand).resolves(SUMMARY);
    const save = (stored: string) =>
      callRoute(routes, PROVIDER, 'PATCH', {
        description: 'For the bank',
        loaded: { description: stored },
      });

    // Act
    const saved = await save('For the shop');
    const outdated = await save('An older one');

    // Assert
    expect(saved.status).toBe(200);
    expect(outdated.status).toBe(409);
    expect(outdated.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
    const calls = controlMock.commandCalls(UpdateCapacityProviderCommand);
    expect(calls.map(({ args }) => args[0].input)).toEqual([
      { capacityProviderId: ID, description: { optionalValue: 'For the bank' } },
    ]);
  });

  it('should delete one and answer 204', async () => {
    controlMock.on(DeleteCapacityProviderCommand).resolves({});
    expect((await callRoute(routes, PROVIDER, 'DELETE')).status).toBe(204);
  });

  it('should list the agent versions of every page by the ID of the agent', async () => {
    // Arrange
    const agentRuntimeArn = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:runtime/lc_a-abc';
    const version = { agentRuntimeArn, status: 'READY' as const };
    controlMock
      .on(ListAgentRuntimeVersionsByCapacityProviderCommand)
      .resolvesOnce({ agentRuntimes: [{ ...version, agentRuntimeVersion: '1' }], nextToken: 'n' })
      .resolvesOnce({ agentRuntimes: [{ ...version, agentRuntimeVersion: '2' }] });

    // Act
    const { body } = await callRoute(routes, `${PROVIDER}/agent-versions`);

    // Assert
    expect(body).toEqual({
      agentVersions: [
        { agentId: 'lc_a-abc', version: '1', status: 'READY' },
        { agentId: 'lc_a-abc', version: '2', status: 'READY' },
      ],
    });
  });
});
