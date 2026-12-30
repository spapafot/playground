import {
  AssociateVPCWithHostedZoneCommand,
  ChangeTagsForResourceCommand,
  CreateHostedZoneCommand,
  DeleteHostedZoneCommand,
  DisassociateVPCFromHostedZoneCommand,
  GetHostedZoneCommand,
  type HostedZone,
  ListHostedZonesCommand,
  ListTagsForResourceCommand,
  Route53Client,
  UpdateHostedZoneCommentCommand,
  UpdateHostedZoneFeaturesCommand,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTagsService } from '../tags/tags-service.js';
import { createHostedZonesService, type HostedZoneSettings } from './hosted-zones-service.js';

const route53Mock = mockClient(Route53Client);
const getClient = () => new Route53Client({});
const service = createHostedZonesService(getClient, createTagsService(getClient));

const PUBLIC_ZONE: HostedZone = {
  Id: '/hostedzone/Z1',
  Name: 'shop.test.',
  CallerReference: 'first',
  Config: { PrivateZone: false, Comment: '', HostedZoneTier: 'STANDARD' },
  ResourceRecordSetCount: 2,
};
const PRIVATE_ZONE: HostedZone = {
  Id: '/hostedzone/Z2',
  Name: 'shop.internal.',
  CallerReference: 'second',
  Config: { PrivateZone: true, Comment: 'Inside the VPC', HostedZoneTier: 'ADVANCED' },
  ResourceRecordSetCount: 3,
  Features: { PublicDNSFallbackStatus: 'DISABLED' },
};
const FIRST_VPC = { vpcId: 'vpc-1', region: 'us-east-1' };
const SECOND_VPC = { vpcId: 'vpc-2', region: 'us-east-1' };

const OPENED: HostedZoneSettings = {
  description: 'Inside the VPC',
  isPublicDnsFallbackEnabled: false,
  vpcs: [FIRST_VPC],
  tags: { team: 'web' },
};

function storePrivateZone(): void {
  route53Mock.on(GetHostedZoneCommand).resolves({
    HostedZone: PRIVATE_ZONE,
    VPCs: [{ VPCId: 'vpc-1', VPCRegion: 'us-east-1' }],
  });
  route53Mock.on(ListTagsForResourceCommand).resolves({
    ResourceTagSet: { ResourceId: 'Z2', Tags: [{ Key: 'team', Value: 'web' }] },
  });
}

beforeEach(() => {
  route53Mock.reset();
});

describe('listHostedZones', () => {
  it('should read every page and drop the prefix of the ID and the dot of the name', async () => {
    // Arrange
    route53Mock
      .on(ListHostedZonesCommand)
      .resolvesOnce({
        HostedZones: [PUBLIC_ZONE],
        IsTruncated: true,
        NextMarker: 'Z2',
        Marker: undefined,
        MaxItems: 1,
      })
      .resolves({
        HostedZones: [PRIVATE_ZONE],
        IsTruncated: false,
        Marker: 'Z2',
        MaxItems: 1,
      });

    // Act
    const hostedZones = await service.listHostedZones();

    // Assert
    expect(hostedZones).toEqual([
      {
        id: 'Z1',
        name: 'shop.test',
        isPrivate: false,
        tier: 'STANDARD',
        recordCount: 2,
        description: null,
        createdByService: null,
      },
      {
        id: 'Z2',
        name: 'shop.internal',
        isPrivate: true,
        tier: 'ADVANCED',
        recordCount: 3,
        description: 'Inside the VPC',
        createdByService: null,
      },
    ]);
  });
});

describe('getHostedZone', () => {
  it('should return name servers, VPCs and features', async () => {
    // Arrange
    route53Mock.on(GetHostedZoneCommand).resolves({
      HostedZone: {
        ...PUBLIC_ZONE,
        Features: {
          AcceleratedRecoveryStatus: 'ENABLE_FAILED',
          FailureReasons: { AcceleratedRecovery: 'Try again.' },
          ChangeHistory: {
            Status: 'ENABLED',
            RetentionStartsAt: new Date('2026-01-02T03:04:05Z'),
          },
          ChangeGuardrails: [{ Name: 'NS_OCCLUSION_CHECK', Status: 'ENABLED' }],
        },
      },
      DelegationSet: { NameServers: ['ns-1.example.com.', 'ns-2.example.net'] },
    });

    // Act
    const zone = await service.getHostedZone('Z1');

    // Assert
    expect(zone).toMatchObject({
      nameServers: ['ns-1.example.com', 'ns-2.example.net'],
      vpcs: [],
      isPublicDnsFallbackEnabled: false,
      acceleratedRecovery: { status: 'ENABLE_FAILED', failureReason: 'Try again.' },
      changeHistory: { isEnabled: true, retentionStartsAt: '2026-01-02T03:04:05.000Z' },
      guardrails: { NS_OCCLUSION_CHECK: 'ENABLED' },
    });
  });
});

describe('createHostedZone', () => {
  const PRIVATE_INPUT = {
    name: 'shop.internal',
    description: null,
    isPrivate: true,
    tier: 'STANDARD' as const,
    isPublicDnsFallbackEnabled: false,
    vpcs: [FIRST_VPC, SECOND_VPC],
    tags: { team: 'web' },
  };

  beforeEach(() => {
    storePrivateZone();
    route53Mock.on(CreateHostedZoneCommand).resolves({
      HostedZone: PRIVATE_ZONE,
      ChangeInfo: undefined,
      DelegationSet: undefined,
      Location: '',
    });
  });

  it('should create a private zone with its first VPC, then add the others and the tags', async () => {
    // Act
    await service.createHostedZone(PRIVATE_INPUT);

    // Assert
    expect(route53Mock.commandCalls(CreateHostedZoneCommand)[0]?.args[0].input).toMatchObject({
      Name: 'shop.internal',
      VPC: { VPCId: 'vpc-1', VPCRegion: 'us-east-1' },
      HostedZoneConfig: { PrivateZone: true, HostedZoneTier: 'STANDARD' },
      EnablePublicDNSFallback: undefined,
    });
    expect(
      route53Mock.commandCalls(AssociateVPCWithHostedZoneCommand).map((call) => call.args[0].input),
    ).toEqual([{ HostedZoneId: 'Z2', VPC: { VPCId: 'vpc-2', VPCRegion: 'us-east-1' } }]);
  });

  it('should delete the new zone when a later step is refused', async () => {
    // Arrange
    route53Mock.on(AssociateVPCWithHostedZoneCommand).rejects(new Error('No such VPC'));

    // Act
    const creation = service.createHostedZone(PRIVATE_INPUT);

    // Assert
    await expect(creation).rejects.toThrow('No such VPC');
    expect(route53Mock.commandCalls(DeleteHostedZoneCommand)[0]?.args[0].input).toEqual({
      Id: 'Z2',
    });
  });
});

describe('updateHostedZone', () => {
  beforeEach(storePrivateZone);

  it('should call Route 53 only for what the user changed', async () => {
    // Act
    await service.updateHostedZone('Z2', { ...OPENED, description: null, loaded: OPENED });

    // Assert
    expect(route53Mock.commandCalls(UpdateHostedZoneCommentCommand)[0]?.args[0].input).toEqual({
      Id: 'Z2',
      Comment: undefined,
    });
    expect(route53Mock.commandCalls(UpdateHostedZoneFeaturesCommand)).toHaveLength(0);
    expect(route53Mock.commandCalls(AssociateVPCWithHostedZoneCommand)).toHaveLength(0);
    expect(route53Mock.commandCalls(ChangeTagsForResourceCommand)).toHaveLength(0);
  });

  it('should add the new VPC before it removes the old one', async () => {
    // Act
    await service.updateHostedZone('Z2', { ...OPENED, vpcs: [SECOND_VPC], loaded: OPENED });

    // Assert
    const vpcCalls = route53Mock
      .calls()
      .map((call) => call.args[0].constructor.name)
      .filter((name) => name.includes('VPC'));
    expect(vpcCalls).toEqual([
      AssociateVPCWithHostedZoneCommand.name,
      DisassociateVPCFromHostedZoneCommand.name,
    ]);
  });

  it('should take the finished steps back when one is refused', async () => {
    // Arrange
    route53Mock.on(DisassociateVPCFromHostedZoneCommand, { HostedZoneId: 'Z2' }).resolves({});
    route53Mock.on(AssociateVPCWithHostedZoneCommand).rejects(new Error('No such VPC'));

    // Act
    const update = service.updateHostedZone('Z2', {
      ...OPENED,
      description: 'New text',
      vpcs: [FIRST_VPC, SECOND_VPC],
      loaded: OPENED,
    });

    // Assert
    await expect(update).rejects.toThrow('No such VPC');
    expect(
      route53Mock
        .commandCalls(UpdateHostedZoneCommentCommand)
        .map((call) => call.args[0].input.Comment),
    ).toEqual(['New text', 'Inside the VPC']);
  });

  it.each([
    ['', 'Mine'],
    [' and the change of one is a blank', 'What  the page showed'],
  ])('should refuse a description that both sides changed%s', async (_, description) => {
    // Arrange
    const loaded = { ...OPENED, description: 'What the page showed' };

    // Act
    const update = service.updateHostedZone('Z2', { ...loaded, description, loaded });

    // Assert
    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(route53Mock.commandCalls(UpdateHostedZoneCommentCommand)).toHaveLength(0);
  });
});
