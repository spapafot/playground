import {
  DescribeInstanceTypeOfferingsCommand,
  DescribeInstanceTypesCommand,
  EC2Client,
  GetInstanceTypesFromInstanceRequirementsCommand,
  type _InstanceType,
  type InstanceTypeOffering,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { instanceTypeCatalog } from './instance-types-catalog.js';
import { createInstanceTypesService } from './instance-types-service.js';
import { createInstanceTypesRoutes } from './routes.js';

/** A type the console export does not have, so its values come from the emulator. */
const EMULATOR_ONLY_TYPE = 'zz9.large' as _InstanceType;
const ZONES = ['us-east-1b', 'us-east-1a'];

const ec2Mock = mockClient(EC2Client);

function regionOffering(instanceType: string): InstanceTypeOffering {
  return {
    InstanceType: instanceType as _InstanceType,
    LocationType: 'region',
    Location: 'us-east-1',
  };
}

function zoneOfferings(instanceType: string): InstanceTypeOffering[] {
  return ZONES.map((zone) => ({
    InstanceType: instanceType as _InstanceType,
    LocationType: 'availability-zone' as const,
    Location: zone,
  }));
}

function mockOfferings(instanceTypes: string[]): void {
  ec2Mock
    .on(DescribeInstanceTypeOfferingsCommand, { LocationType: 'region' })
    .resolves({ InstanceTypeOfferings: instanceTypes.map(regionOffering) });
  ec2Mock
    .on(DescribeInstanceTypeOfferingsCommand, { LocationType: 'availability-zone' })
    .resolves({ InstanceTypeOfferings: instanceTypes.flatMap(zoneOfferings) });
  ec2Mock.on(DescribeInstanceTypesCommand).resolves({ InstanceTypes: [] });
}

function mockEmulatorOnlyType(): void {
  ec2Mock.on(DescribeInstanceTypesCommand).resolves({
    InstanceTypes: [
      {
        InstanceType: EMULATOR_ONLY_TYPE,
        CurrentGeneration: true,
        FreeTierEligible: false,
        BareMetal: false,
        Hypervisor: 'nitro',
        ProcessorInfo: {
          SupportedArchitectures: ['arm64'],
          SustainedClockSpeedInGhz: 2.6,
          SupportedFeatures: ['nested-virtualization'],
        },
        NitroEnclavesSupport: 'supported',
        VCpuInfo: {
          DefaultVCpus: 2,
          DefaultCores: 2,
          DefaultThreadsPerCore: 1,
          ValidCores: [1, 2],
          ValidThreadsPerCore: [1],
        },
        MemoryInfo: { SizeInMiB: 8192 },
        InstanceStorageSupported: false,
        NetworkInfo: {
          NetworkPerformance: 'Up to 10 Gigabit',
          MaximumNetworkInterfaces: 3,
          EnaSupport: 'required',
          FlexibleEnaQueuesSupport: 'supported',
          NetworkCards: [
            { DefaultEnaQueueCountPerInterface: 8, MaximumEnaQueueCountPerInterface: 32 },
          ],
          EnaSrdSupported: true,
          EfaSupported: true,
          BandwidthWeightings: ['default', 'ebs-1', 'vpc-1'],
        },
        PlacementGroupInfo: { SupportedStrategies: ['cluster', 'partition', 'spread'] },
        SupportedRootDeviceTypes: ['ebs'],
      },
    ],
  });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('createInstanceTypesService', () => {
  it('should enrich an offered type from the catalog with prices and zones', async () => {
    // Arrange
    mockOfferings(['t3.micro']);
    ec2Mock.on(DescribeInstanceTypesCommand).resolves({
      InstanceTypes: [
        {
          InstanceType: 't3.micro',
          VCpuInfo: { ValidCores: [1], ValidThreadsPerCore: [1, 2] },
          NitroEnclavesSupport: 'unsupported',
          ProcessorInfo: { SupportedFeatures: [] },
        },
      ],
    });
    const service = createInstanceTypesService(() => createTestContext().ec2());

    // Act
    const { instanceTypes } = await service.listInstanceTypes();

    // Assert
    expect(instanceTypes).toHaveLength(1);
    expect(instanceTypes[0]).toMatchObject({
      instanceType: 't3.micro',
      family: 't3',
      size: 'micro',
      source: 'catalog',
      freeTierEligible: true,
      currentGeneration: true,
      vcpus: 2,
      architecture: 'x86_64',
      memoryGiB: 1,
      storageGb: 0,
      storageType: null,
      networkPerformance: 'Up to 5 Gigabit',
      onDemandPricing: {
        linux: '0.012 USD per Hour',
        windows: '0.0212 USD per Hour',
        suse: '0.012 USD per Hour',
        rhel: '0.0408 USD per Hour',
        ubuntuPro: '0.0155 USD per Hour',
      },
      availabilityZones: ['us-east-1a', 'us-east-1b'],
      details: { cores: 1, validCores: '1', placementGroupStrategies: 'partition, spread' },
      launchSupport: { validCores: [1], validThreadsPerCore: [1, 2], nitroEnclaves: false },
    });
  });

  it('should use the emulator values and no prices for a type the catalog lacks', async () => {
    // Arrange
    mockOfferings([EMULATOR_ONLY_TYPE]);
    mockEmulatorOnlyType();
    const service = createInstanceTypesService(() => createTestContext().ec2());

    // Act
    const { instanceTypes } = await service.listInstanceTypes();

    // Assert
    expect(instanceTypes[0]).toMatchObject({
      instanceType: EMULATOR_ONLY_TYPE,
      family: 'zz9',
      size: 'large',
      source: 'emulator',
      freeTierEligible: false,
      currentGeneration: true,
      vcpus: 2,
      architecture: 'arm64',
      memoryGiB: 8,
      storageGb: 0,
      networkPerformance: 'Up to 10 Gigabit',
      onDemandPricing: { linux: null, windows: null, suse: null, rhel: null, ubuntuPro: null },
      details: {
        validCores: '1,2',
        placementGroupStrategies: 'cluster, partition, spread',
        rootDeviceTypes: 'ebs',
        enaQueuesSupport: true,
        gpus: 0,
      },
      launchSupport: {
        validCores: [1, 2],
        validThreadsPerCore: [1],
        nitroEnclaves: true,
        nestedVirtualization: true,
        amdSevSnp: false,
        enaExpress: true,
        enaQueues: { default: 8, maximum: 32 },
        elasticFabricAdapter: true,
        bandwidthWeightings: ['default', 'ebs-1', 'vpc-1'],
      },
    });
  });

  it('should count offered, enriched, emulator-only and skipped catalog types', async () => {
    // Arrange
    mockOfferings(['t3.micro', 't3.xlarge', EMULATOR_ONLY_TYPE]);
    mockEmulatorOnlyType();
    const service = createInstanceTypesService(() => createTestContext().ec2());

    // Act
    const { counts } = await service.listInstanceTypes();

    // Assert
    expect(counts).toEqual({
      offered: 3,
      fromCatalog: 2,
      fromEmulator: 1,
      catalogOnlySkipped: instanceTypeCatalog.size - 2,
    });
  });

  it('should sort sizes numerically within a family', async () => {
    // Arrange
    mockOfferings(['m5.large', 'm5.12xlarge', 'm5.4xlarge']);
    const service = createInstanceTypesService(() => createTestContext().ec2());

    // Act
    const { instanceTypes } = await service.listInstanceTypes();

    // Assert
    expect(instanceTypes.map((type) => type.instanceType)).toEqual([
      'm5.4xlarge',
      'm5.12xlarge',
      'm5.large',
    ]);
  });

  it('should build the list once per client and again for a new emulator session', async () => {
    // Arrange
    mockOfferings(['t3.micro']);
    let client = new EC2Client({ region: 'us-east-1' });
    const service = createInstanceTypesService(() => client);

    // Act
    await service.listInstanceTypes();
    await service.listInstanceTypes();
    const callsForFirstSession = ec2Mock.commandCalls(DescribeInstanceTypeOfferingsCommand).length;
    client = new EC2Client({ region: 'us-east-1' });
    await service.listInstanceTypes();

    // Assert
    expect(callsForFirstSession).toBe(2);
    expect(ec2Mock.commandCalls(DescribeInstanceTypeOfferingsCommand)).toHaveLength(4);
  });

  it('should not keep a failed build in the cache', async () => {
    // Arrange
    ec2Mock.on(DescribeInstanceTypeOfferingsCommand).rejects(new Error('Emulator down'));
    const client = new EC2Client({ region: 'us-east-1' });
    const service = createInstanceTypesService(() => client);
    await expect(service.listInstanceTypes()).rejects.toThrow('Emulator down');
    ec2Mock.reset();
    mockOfferings(['t3.micro']);

    // Act
    const { instanceTypes } = await service.listInstanceTypes();

    // Assert
    expect(instanceTypes.map((type) => type.instanceType)).toEqual(['t3.micro']);
  });
});

describe('EC2 instance types routes', () => {
  it('should answer the merged list and the counts', async () => {
    // Arrange
    mockOfferings(['t3.micro']);
    const routes = createInstanceTypesRoutes(createTestContext());

    // Act
    const response = await callRoutes(routes, '/');

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      instanceTypes: [{ instanceType: 't3.micro', source: 'catalog' }],
      counts: { offered: 1, fromCatalog: 1, fromEmulator: 0 },
    });
  });
});

describe('POST /search', () => {
  const routes = createInstanceTypesRoutes(createTestContext());

  function searches() {
    return ec2Mock
      .commandCalls(GetInstanceTypesFromInstanceRequirementsCommand)
      .map((call) => call.args[0].input);
  }

  it('should search every page with the given limits', async () => {
    // Arrange
    ec2Mock
      .on(GetInstanceTypesFromInstanceRequirementsCommand)
      .resolvesOnce({ InstanceTypes: [{ InstanceType: 't3.medium' }], NextToken: 'next' })
      .resolves({ InstanceTypes: [{ InstanceType: 'c5.large' }] });

    // Act
    const response = await callRoutes(routes, '/search', 'POST', {
      architecture: 'x86_64',
      cpuManufacturer: 'intel',
      vcpus: { min: 2, max: 2 },
      memoryGiB: { min: 0.5, max: 4 },
      storageGb: { min: 100 },
      networkGbps: { max: 12.5 },
    });

    // Assert
    expect(response).toEqual({ status: 200, body: { instanceTypes: ['t3.medium', 'c5.large'] } });
    expect(searches()).toHaveLength(2);
    expect(searches()[0]).toMatchObject({
      ArchitectureTypes: ['x86_64'],
      InstanceRequirements: {
        VCpuCount: { Min: 2, Max: 2 },
        MemoryMiB: { Min: 512, Max: 4096 },
        CpuManufacturers: ['intel'],
        TotalLocalStorageGB: { Min: 100 },
        NetworkBandwidthGbps: { Max: 12.5 },
        BurstablePerformance: 'included',
      },
    });
  });

  it('should search all architectures without limits when nothing is asked for', async () => {
    // Arrange
    ec2Mock.on(GetInstanceTypesFromInstanceRequirementsCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/search', 'POST', {});

    // Assert
    expect(response.body).toEqual({ instanceTypes: [] });
    expect(searches()[0]).toMatchObject({
      ArchitectureTypes: expect.arrayContaining(['x86_64', 'arm64']),
      InstanceRequirements: { VCpuCount: { Min: 0 }, MemoryMiB: { Min: 0 } },
    });
    expect(searches()[0]?.InstanceRequirements?.TotalLocalStorageGB).toBeUndefined();
  });

  it.each([{ vcpus: { min: 2_147_483_648 } }, { memoryGiB: { max: 2_097_152 } }])(
    'should refuse the number of %j, which the emulator cannot read',
    async (search) => {
      // Act
      const response = await callRoutes(routes, '/search', 'POST', search);

      // Assert
      expect(response.status).toBe(400);
      expect(searches()).toHaveLength(0);
    },
  );

  it('should refuse a minimum above the maximum', async () => {
    // Act
    const response = await callRoutes(routes, '/search', 'POST', { vcpus: { min: 8, max: 2 } });

    // Assert
    expect(response.status).toBe(400);
    expect(searches()).toHaveLength(0);
  });
});
