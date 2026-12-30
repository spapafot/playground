import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  ChangeTagsForResourceCommand,
  CreateHealthCheckCommand,
  DeleteHealthCheckCommand,
  GetHealthCheckCommand,
  type HealthCheckConfig,
  ListHealthChecksCommand,
  ListTagsForResourceCommand,
  Route53Client,
  UpdateHealthCheckCommand,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTagsService } from '../tags/tags-service.js';
import type { HealthCheckSettings } from './health-check-mappers.js';
import { createHealthChecksService } from './health-checks-service.js';
import { createHealthStatusService } from './health-status-service.js';

const ID = 'check-1';
const route53Mock = mockClient(Route53Client);
const cloudWatchMock = mockClient(CloudWatchClient);
const getClient = () => new Route53Client({});
const service = createHealthChecksService(getClient, createTagsService(getClient));
const statuses = createHealthStatusService(getClient, () => new CloudWatchClient({}));

const STORED_CONFIG: HealthCheckConfig = {
  Type: 'HTTPS_STR_MATCH',
  FullyQualifiedDomainName: 'www.example.com',
  Port: 443,
  ResourcePath: '/health',
  SearchString: 'fine',
  RequestInterval: 30,
  FailureThreshold: 3,
  MeasureLatency: true,
  Inverted: false,
  Disabled: false,
  EnableSNI: true,
  Regions: ['us-east-1', 'us-west-1', 'eu-west-1'],
};
const STORED: HealthCheckSettings = {
  type: 'HTTPS_STR_MATCH',
  isPrivateEndpoint: false,
  healthCheckSourceId: null,
  ipAddress: null,
  domainName: 'www.example.com',
  port: 443,
  path: '/health',
  searchString: 'fine',
  requestInterval: 30,
  failureThreshold: 3,
  measuresLatency: true,
  sendsServerName: true,
  regions: ['us-east-1', 'us-west-1', 'eu-west-1'],
  isInverted: false,
  isDisabled: false,
  childHealthCheckIds: [],
  healthThreshold: null,
  alarm: null,
  insufficientDataStatus: null,
};

function mockStored(config: HealthCheckConfig = STORED_CONFIG): void {
  route53Mock.on(GetHealthCheckCommand).resolves({
    HealthCheck: {
      Id: ID,
      CallerReference: 'reference',
      HealthCheckConfig: config,
      HealthCheckVersion: 7,
    },
  });
  route53Mock.on(ListTagsForResourceCommand).resolves({
    ResourceTagSet: {
      ResourceType: 'healthcheck',
      ResourceId: ID,
      Tags: [
        { Key: 'Name', Value: 'web' },
        { Key: 'team', Value: 'shop' },
      ],
    },
  });
  route53Mock.on(ChangeTagsForResourceCommand).resolves({});
  route53Mock.on(UpdateHealthCheckCommand).resolves({});
}

const updateInputs = () =>
  route53Mock.commandCalls(UpdateHealthCheckCommand).map((call) => call.args[0].input);

function edit(change: Partial<HealthCheckSettings>, name: string | null = 'web') {
  return service.updateHealthCheck(ID, {
    name,
    settings: { ...STORED, ...change },
    loaded: { name: 'web', settings: STORED },
  });
}

beforeEach(() => {
  route53Mock.reset();
  cloudWatchMock.reset();
});

describe('updateHealthCheck', () => {
  it('should send only the setting that the user changed, with the version', async () => {
    // Arrange
    mockStored();

    // Act
    await edit({ failureThreshold: 5 });

    // Assert
    expect(updateInputs()).toEqual([
      { HealthCheckId: ID, HealthCheckVersion: 7, FailureThreshold: 5 },
    ]);
    expect(route53Mock.commandCalls(ChangeTagsForResourceCommand)).toHaveLength(0);
  });

  it('should reset a path and Regions that were emptied', async () => {
    // Arrange
    mockStored();

    // Act
    await edit({ path: null, regions: [] });

    // Assert
    expect(updateInputs()).toEqual([
      expect.objectContaining({ ResetElements: ['ResourcePath', 'Regions'] }),
    ]);
  });

  it('should keep a setting that somebody else changed meanwhile', async () => {
    // Arrange
    mockStored({ ...STORED_CONFIG, FailureThreshold: 8 });

    // Act
    await edit({ searchString: 'ok' });

    // Assert
    expect(updateInputs()).toEqual([
      { HealthCheckId: ID, HealthCheckVersion: 7, SearchString: 'ok' },
    ]);
  });

  it('should refuse a change of a setting that somebody else changed too', async () => {
    // Arrange
    mockStored({ ...STORED_CONFIG, FailureThreshold: 8 });

    // Act and assert
    await expect(edit({ failureThreshold: 5 })).rejects.toThrow(/changed since you opened/);
    expect(updateInputs()).toEqual([]);
  });

  it('should refuse a search string that differs only in blanks when somebody else changed it', async () => {
    // Arrange
    mockStored({ ...STORED_CONFIG, SearchString: 'down' });
    const loaded = { name: 'web', settings: { ...STORED, searchString: 'all good' } };

    // Act
    const update = service.updateHealthCheck(ID, {
      name: 'web',
      settings: { ...STORED, searchString: 'all  good' },
      loaded,
    });

    // Assert
    await expect(update).rejects.toThrow(/changed since you opened/);
    expect(updateInputs()).toEqual([]);
  });

  it('should refuse to change the type', async () => {
    // Arrange
    mockStored();

    // Act and assert
    await expect(edit({ type: 'HTTPS' })).rejects.toThrow(
      "The type of a health check can't be changed.",
    );
  });

  it('should change only the tag of the name when nothing else changed', async () => {
    // Arrange
    mockStored();

    // Act
    await edit({}, 'shop');

    // Assert
    expect(
      route53Mock.commandCalls(ChangeTagsForResourceCommand).map((call) => call.args[0].input),
    ).toEqual([
      expect.objectContaining({
        AddTags: [{ Key: 'Name', Value: 'shop' }],
        RemoveTagKeys: undefined,
      }),
    ]);
    expect(updateInputs()).toEqual([]);
  });
});

describe('createHealthCheck', () => {
  const NEW_CHECK = {
    HealthCheck: {
      Id: ID,
      CallerReference: 'reference',
      HealthCheckConfig: STORED_CONFIG,
      HealthCheckVersion: 1,
    },
    Location: '',
  };

  it('should leave out what a calculated health check does not have', async () => {
    // Arrange
    route53Mock.on(CreateHealthCheckCommand).resolves(NEW_CHECK);

    // Act
    await service.createHealthCheck({
      settings: {
        ...STORED,
        type: 'CALCULATED',
        childHealthCheckIds: ['a', 'b'],
        healthThreshold: 1,
      },
      tags: {},
    });

    // Assert
    expect(
      route53Mock.commandCalls(CreateHealthCheckCommand)[0]?.args[0].input.HealthCheckConfig,
    ).toEqual({
      Type: 'CALCULATED',
      Inverted: false,
      Disabled: false,
      ChildHealthChecks: ['a', 'b'],
      HealthThreshold: 1,
    });
  });

  it('should delete the health check when its tags are refused', async () => {
    // Arrange
    route53Mock.on(CreateHealthCheckCommand).resolves(NEW_CHECK);
    route53Mock.on(ListTagsForResourceCommand).resolves({});
    route53Mock.on(ChangeTagsForResourceCommand).rejects(new Error('Bad tag'));
    route53Mock.on(DeleteHealthCheckCommand).resolves({});

    // Act
    const creation = service.createHealthCheck({ settings: STORED, tags: { Name: 'web' } });

    // Assert
    await expect(creation).rejects.toThrow('Bad tag');
    expect(route53Mock.commandCalls(DeleteHealthCheckCommand)[0]?.args[0].input.HealthCheckId).toBe(
      ID,
    );
  });
});

describe('listStatuses', () => {
  it('should give each health check its newest status', async () => {
    // Arrange
    const check = { CallerReference: 'x', HealthCheckConfig: STORED_CONFIG, HealthCheckVersion: 1 };
    route53Mock.on(ListHealthChecksCommand).resolves({
      HealthChecks: [
        { Id: 'a', ...check },
        { Id: 'b', ...check },
      ],
      IsTruncated: false,
    });
    cloudWatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        {
          Id: 'check0',
          Timestamps: [new Date('2026-01-01T10:00:00Z'), new Date('2026-01-01T10:01:00Z')],
          Values: [0, 1],
        },
        { Id: 'check1', Timestamps: [], Values: [] },
      ],
    });

    // Act
    const found = await statuses.listStatuses();

    // Assert
    expect(found.map(({ healthCheckId, isHealthy }) => [healthCheckId, isHealthy])).toEqual([
      ['a', true],
      ['b', null],
    ]);
    expect(found[0]?.history).toHaveLength(2);
  });
});
