import {
  EC2Client,
  ListImagesInRecycleBinCommand,
  ListSnapshotsInRecycleBinCommand,
  ListVolumesInRecycleBinCommand,
  RestoreVolumeFromRecycleBinCommand,
  EC2ServiceException,
} from '@aws-sdk/client-ec2';
import {
  CreateRuleCommand,
  GetRuleCommand,
  ListRulesCommand,
  ListTagsForResourceCommand,
  LockRuleCommand,
  RbinClient,
  ResourceNotFoundException,
  TagResourceCommand,
  UnlockRuleCommand,
  UntagResourceCommand,
  UpdateRuleCommand,
} from '@aws-sdk/client-rbin';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createRecycleBinRoutes } from './routes.js';

const RULE_ID = '00000000001';
const RULE_ARN = `arn:aws:rbin:us-east-1:000000000000:rule/${RULE_ID}`;
const rbinMock = mockClient(RbinClient);
const ec2Mock = mockClient(EC2Client);
const routes = createRecycleBinRoutes(createTestContext());

const storedRule = {
  Identifier: RULE_ID,
  RuleArn: RULE_ARN,
  Description: 'Keep snapshots',
  ResourceType: 'EBS_SNAPSHOT' as const,
  RetentionPeriod: { RetentionPeriodValue: 14, RetentionPeriodUnit: 'DAYS' as const },
  Status: 'available' as const,
  ResourceTags: [{ ResourceTagKey: 'env', ResourceTagValue: 'prod' }, { ResourceTagKey: 'keep' }],
  ExcludeResourceTags: [],
};

const ruleDto = {
  ruleId: RULE_ID,
  arn: RULE_ARN,
  name: 'nightly',
  description: 'Keep snapshots',
  resourceType: 'EBS_SNAPSHOT',
  retentionDays: 14,
  status: 'available',
  resourceTags: [
    { key: 'env', value: 'prod' },
    { key: 'keep', value: null },
  ],
  excludeResourceTags: [],
  lockState: 'unlocked',
  unlockDelayDays: null,
  unlocksAt: null,
  tags: [{ key: 'Name', value: 'nightly' }],
};

beforeEach(() => {
  rbinMock.reset();
  ec2Mock.reset();
  rbinMock.on(GetRuleCommand).resolves(storedRule);
  rbinMock.on(ListTagsForResourceCommand).resolves({ Tags: [{ Key: 'Name', Value: 'nightly' }] });
});

describe('retention rule routes', () => {
  it('should list the rules of every resource type, without one that was just deleted', async () => {
    // Arrange
    rbinMock
      .on(ListRulesCommand)
      .resolves({ Rules: [] })
      .on(ListRulesCommand, { ResourceType: 'EBS_SNAPSHOT' })
      .resolves({ Rules: [{ Identifier: RULE_ID }], NextToken: 'page-2' })
      .on(ListRulesCommand, { ResourceType: 'EBS_SNAPSHOT', NextToken: 'page-2' })
      .resolves({ Rules: [{ Identifier: '00000000002' }] });
    rbinMock
      .on(GetRuleCommand, { Identifier: '00000000002' })
      .rejects(new ResourceNotFoundException({ message: 'gone', $metadata: {} }));

    // Act
    const response = await callRoutes(routes, '/rules');

    // Assert
    expect(response.body).toEqual({ rules: [ruleDto] });
    expect(
      rbinMock.commandCalls(ListRulesCommand).map((call) => call.args[0].input.ResourceType),
    ).toEqual(expect.arrayContaining(['EBS_SNAPSHOT', 'EC2_IMAGE', 'EBS_VOLUME']));
  });

  it('should answer the lock of a rule that is being unlocked', async () => {
    // Arrange
    rbinMock.on(GetRuleCommand).resolves({
      ...storedRule,
      ResourceTags: [],
      LockState: 'pending_unlock',
      LockConfiguration: { UnlockDelay: { UnlockDelayValue: 7, UnlockDelayUnit: 'DAYS' } },
      LockEndTime: new Date('2027-01-05T10:00:00Z'),
    });

    // Act
    const response = await callRoutes(routes, `/rules/${RULE_ID}`);

    // Assert
    expect(response.body).toMatchObject({
      rule: {
        lockState: 'pending_unlock',
        unlockDelayDays: 7,
        unlocksAt: '2027-01-05T10:00:00.000Z',
      },
    });
  });

  it('should create a locked rule for every resource, with its name as a tag', async () => {
    // Arrange
    rbinMock.on(CreateRuleCommand).resolves({ Identifier: RULE_ID });

    // Act
    const response = await callRoutes(routes, '/rules', 'POST', {
      name: 'nightly',
      resourceType: 'EC2_IMAGE',
      retentionDays: 30,
      unlockDelayDays: 7,
      tags: [{ key: 'team', value: 'ops' }],
    });

    // Assert
    expect(response).toEqual({ status: 201, body: { rule: { ruleId: RULE_ID } } });
    expect(rbinMock.commandCalls(CreateRuleCommand)[0]?.args[0].input).toEqual({
      ResourceType: 'EC2_IMAGE',
      Description: undefined,
      RetentionPeriod: { RetentionPeriodValue: 30, RetentionPeriodUnit: 'DAYS' },
      ResourceTags: [],
      ExcludeResourceTags: [],
      LockConfiguration: { UnlockDelay: { UnlockDelayValue: 7, UnlockDelayUnit: 'DAYS' } },
      Tags: [
        { Key: 'team', Value: 'ops' },
        { Key: 'Name', Value: 'nightly' },
      ],
    });
  });

  it.each([
    ['a volume that is kept for more than 7 days', { resourceType: 'EBS_VOLUME' }],
    ['a period of more than a year', { retentionDays: 366 }],
    [
      'a lock on a rule for some tags',
      { unlockDelayDays: 7, resourceTags: [{ key: 'env', value: 'prod' }] },
    ],
    [
      'a lock on a rule with exclusions',
      { unlockDelayDays: 7, excludeResourceTags: [{ key: 'a' }] },
    ],
    ['an unlock delay of less than 7 days', { unlockDelayDays: 6 }],
    [
      'both kinds of tags',
      { resourceTags: [{ key: 'env' }], excludeResourceTags: [{ key: 'keep' }] },
    ],
  ])('should refuse %s', async (_name, changes) => {
    // Act
    const response = await callRoutes(routes, '/rules', 'POST', {
      resourceType: 'EBS_SNAPSHOT',
      retentionDays: 30,
      ...changes,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(rbinMock.commandCalls(CreateRuleCommand)).toHaveLength(0);
  });

  it('should change only the settings that are sent', async () => {
    // Arrange
    rbinMock.on(UpdateRuleCommand).resolves({ RuleArn: RULE_ARN });
    rbinMock.on(TagResourceCommand).resolves({});
    rbinMock.on(UntagResourceCommand).resolves({});

    // Act
    const described = await callRoutes(routes, `/rules/${RULE_ID}`, 'PATCH', {
      description: 'Weekly backups',
    });
    const renamed = await callRoutes(routes, `/rules/${RULE_ID}`, 'PATCH', {
      name: 'weekly',
      retentionDays: 3,
      resourceTags: [{ key: 'keep', value: null }],
      excludeResourceTags: [],
    });
    const unnamed = await callRoutes(routes, `/rules/${RULE_ID}`, 'PATCH', { name: '' });

    // Assert
    expect([described.status, renamed.status, unnamed.status]).toEqual([204, 204, 204]);
    const updates = rbinMock.commandCalls(UpdateRuleCommand).map((call) => call.args[0].input);
    expect(JSON.parse(JSON.stringify(updates))).toEqual([
      { Identifier: RULE_ID, Description: 'Weekly backups' },
      {
        Identifier: RULE_ID,
        RetentionPeriod: { RetentionPeriodValue: 3, RetentionPeriodUnit: 'DAYS' },
        ResourceTags: [{ ResourceTagKey: 'keep' }],
        ExcludeResourceTags: [],
      },
      { Identifier: RULE_ID },
    ]);
    expect(rbinMock.commandCalls(TagResourceCommand)).toHaveLength(1);
    expect(rbinMock.commandCalls(UntagResourceCommand)).toHaveLength(1);
    expect(rbinMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: RULE_ARN,
      Tags: [{ Key: 'Name', Value: 'weekly' }],
    });
    expect(rbinMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: RULE_ARN,
      TagKeys: ['Name'],
    });
  });

  it('should lock a rule with its unlock delay, and start the unlock', async () => {
    // Arrange
    rbinMock.on(LockRuleCommand).resolves({});
    rbinMock.on(UnlockRuleCommand).resolves({});

    // Act
    const locked = await callRoutes(routes, `/rules/${RULE_ID}/lock`, 'PUT', {
      unlockDelayDays: 30,
    });
    const unlocked = await callRoutes(routes, `/rules/${RULE_ID}/lock`, 'DELETE');

    // Assert
    expect([locked.status, unlocked.status]).toEqual([204, 204]);
    expect(rbinMock.commandCalls(LockRuleCommand)[0]?.args[0].input).toEqual({
      Identifier: RULE_ID,
      LockConfiguration: { UnlockDelay: { UnlockDelayValue: 30, UnlockDelayUnit: 'DAYS' } },
    });
    expect(rbinMock.commandCalls(UnlockRuleCommand)[0]?.args[0].input).toEqual({
      Identifier: RULE_ID,
    });
  });
});

describe('recycled resource routes', () => {
  const RecycleBinEnterTime = new Date('2026-12-23T10:00:00Z');
  const RecycleBinExitTime = new Date('2026-12-30T10:00:00Z');
  const times = { enteredAt: '2026-12-23T10:00:00.000Z', exitsAt: '2026-12-30T10:00:00.000Z' };

  it('should list the snapshots, AMIs and volumes in one shape', async () => {
    // Arrange
    ec2Mock.on(ListSnapshotsInRecycleBinCommand).resolves({
      Snapshots: [
        { SnapshotId: 'snap-1', VolumeId: 'vol-1', RecycleBinEnterTime, RecycleBinExitTime },
      ],
    });
    ec2Mock.on(ListImagesInRecycleBinCommand).resolves({
      Images: [{ ImageId: 'ami-1', Name: 'web', RecycleBinEnterTime, RecycleBinExitTime }],
    });
    ec2Mock.on(ListVolumesInRecycleBinCommand).resolves({
      Volumes: [{ VolumeId: 'vol-2', Size: 8, RecycleBinEnterTime, RecycleBinExitTime }],
    });
    const list = async (resourceType: string) =>
      (await callRoutes(routes, `/resources?resourceType=${resourceType}`)).body;
    const empty = { name: null, description: null, volumeId: null, sizeGiB: null, ...times };

    // Act
    const bodies = [await list('EBS_SNAPSHOT'), await list('EC2_IMAGE'), await list('EBS_VOLUME')];

    // Assert
    expect(bodies).toEqual([
      {
        resources: [
          { ...empty, resourceId: 'snap-1', resourceType: 'EBS_SNAPSHOT', volumeId: 'vol-1' },
        ],
      },
      { resources: [{ ...empty, resourceId: 'ami-1', resourceType: 'EC2_IMAGE', name: 'web' }] },
      { resources: [{ ...empty, resourceId: 'vol-2', resourceType: 'EBS_VOLUME', sizeGiB: 8 }] },
    ]);
  });

  it('should say that a resource has left the bin when it cannot be restored', async () => {
    // Arrange
    ec2Mock.on(RestoreVolumeFromRecycleBinCommand).rejects(
      new EC2ServiceException({
        name: 'InvalidVolumeID.Malformed',
        message: "The volume ID 'vol-0abc' is malformed",
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/resources/EBS_VOLUME/vol-0abc/restore', 'POST');

    // Assert
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      error: { message: expect.stringContaining('vol-0abc is no longer in the Recycle Bin.') },
    });
  });

  it('should restore a volume', async () => {
    // Arrange
    ec2Mock.on(RestoreVolumeFromRecycleBinCommand).resolves({ Return: true });

    // Act
    const response = await callRoutes(routes, '/resources/EBS_VOLUME/vol-0abc/restore', 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(RestoreVolumeFromRecycleBinCommand)[0]?.args[0].input).toEqual({
      VolumeId: 'vol-0abc',
    });
  });
});
