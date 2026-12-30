import {
  CreateResourceRecordSetProtectionsCommand,
  DeleteResourceRecordSetProtectionsCommand,
  ListHostedZoneChangeBatchesCommand,
  ListResourceRecordSetChangesCommand,
  ListResourceRecordSetProtectionsCommand,
  Route53Client,
  UpdateHostedZoneFeaturesCommand,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFeaturesService } from './features-service.js';
import { createProtectionsService } from './protections-service.js';

const SUBMITTED = {
  Operation: 'ChangeResourceRecordSets' as const,
  SubmittedAt: new Date('2026-12-01T10:00:00Z'),
};
const ZONE_ID = 'Z00000000000000000001';
const route53Mock = mockClient(Route53Client);
const features = createFeaturesService(() => new Route53Client({}));
const protections = createProtectionsService(() => new Route53Client({}));

beforeEach(() => {
  route53Mock.reset();
});

describe('saveGuardrails', () => {
  it('should send only the given checks, all in one call', async () => {
    // Arrange
    route53Mock.on(UpdateHostedZoneFeaturesCommand).resolves({});

    // Act
    await features.saveGuardrails(ZONE_ID, {
      NS_OCCLUSION_CHECK: 'ENABLED',
      ALIAS_TARGET_CHECK: 'DISABLED',
    });

    // Assert
    expect(
      route53Mock
        .commandCalls(UpdateHostedZoneFeaturesCommand)
        .map(({ args: [command] }) => command.input),
    ).toEqual([
      {
        HostedZoneId: ZONE_ID,
        ChangeGuardrails: [
          { Name: 'NS_OCCLUSION_CHECK', Status: 'ENABLED' },
          { Name: 'ALIAS_TARGET_CHECK', Status: 'DISABLED' },
        ],
      },
    ]);
  });

  it('should send nothing without a change', async () => {
    // Act
    await features.saveGuardrails(ZONE_ID, {});

    // Assert
    expect(route53Mock.calls()).toHaveLength(0);
  });
});

describe('the change history', () => {
  it('should read every page of the changes', async () => {
    // Arrange
    route53Mock
      .on(ListHostedZoneChangeBatchesCommand)
      .resolvesOnce({
        ChangeBatchSummaries: [{ ...SUBMITTED, ChangeId: 'C1', Comment: '', ChangeCount: 2 }],
        NextToken: 'next',
      })
      .resolvesOnce({ ChangeBatchSummaries: [{ ...SUBMITTED, ChangeId: 'C2', ChangeCount: 1 }] });

    // Act
    const batches = await features.listChangeBatches(ZONE_ID);

    // Assert
    expect(batches).toMatchObject([
      { changeId: 'C1', submittedAt: '2026-12-01T10:00:00.000Z', comment: null, changeCount: 2 },
      { changeId: 'C2', changeCount: 1 },
    ]);
  });

  it('should show the changed records with readable names', async () => {
    // Arrange
    route53Mock.on(ListResourceRecordSetChangesCommand).resolves({
      ResourceRecordSetChanges: [
        {
          ...SUBMITTED,
          ChangeId: 'C1',
          Action: 'CREATE',
          ResourceRecordSet: {
            Name: '\\052.shop.test.',
            Type: 'A',
            TTL: 60,
            ResourceRecords: [{ Value: '203.0.113.1' }],
          },
        },
      ],
    });

    // Act
    const changes = await features.listRecordChanges(ZONE_ID);

    // Assert
    expect(changes).toMatchObject([
      {
        changeId: 'C1',
        action: 'CREATE',
        record: { name: '*.shop.test', values: ['203.0.113.1'] },
      },
    ]);
  });
});

describe('record protections', () => {
  it('should read every page with readable names', async () => {
    // Arrange
    route53Mock
      .on(ListResourceRecordSetProtectionsCommand)
      .resolvesOnce({
        ResourceRecordSetProtections: [
          { RecordName: '\\052.shop.test.', RecordType: 'A', Comment: 'Keep' },
        ],
        NextToken: 'next',
      })
      .resolvesOnce({
        ResourceRecordSetProtections: [{ RecordName: 'shop.test.', RecordType: 'TXT' }],
      });

    // Act and assert
    await expect(protections.listProtections(ZONE_ID)).resolves.toEqual([
      { recordName: '*.shop.test', recordType: 'A', comment: 'Keep' },
      { recordName: 'shop.test', recordType: 'TXT', comment: null },
    ]);
  });

  it('should show each reason of a refused protection', async () => {
    // Arrange
    route53Mock.on(CreateResourceRecordSetProtectionsCommand).rejects(
      Object.assign(new Error('The batch is not valid'), {
        name: 'InvalidResourceRecordSetProtectionBatch',
        Errors: [{ Message: 'other.test is outside of the zone' }],
      }),
    );

    // Act
    const creation = protections.addProtections(ZONE_ID, [
      { recordName: 'other.test', recordType: 'A', comment: null },
    ]);

    // Assert
    await expect(creation).rejects.toThrow('other.test is outside of the zone');
  });

  it('should remove a protection by its name and type', async () => {
    // Arrange
    route53Mock.on(DeleteResourceRecordSetProtectionsCommand).resolves({});

    // Act
    await protections.removeProtections(ZONE_ID, [{ recordName: 'shop.test', recordType: 'TXT' }]);

    // Assert
    expect(
      route53Mock.commandCalls(DeleteResourceRecordSetProtectionsCommand)[0]?.args[0].input,
    ).toEqual({
      HostedZoneId: ZONE_ID,
      Protections: [{ RecordName: 'shop.test', RecordType: 'TXT' }],
    });
  });
});
