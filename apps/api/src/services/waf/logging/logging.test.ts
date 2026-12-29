import {
  DescribeDeliveryStreamCommand,
  FirehoseClient,
  ListDeliveryStreamsCommand,
} from '@aws-sdk/client-firehose';
import {
  DeleteLoggingConfigurationCommand,
  GetLoggingConfigurationCommand,
  GetWebACLCommand,
  type LoggingConfiguration,
  PutLoggingConfigurationCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, wafError } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const firehoseMock = mockClient(FirehoseClient);
const send = createTestRoutes();

const PATH = '/web-acls/regional/shop/1/logging';
const ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop/1';
const LOG_GROUP = 'arn:aws:logs:us-east-1:000000000000:log-group:aws-waf-logs-shop';
const BUCKET = 'arn:aws:s3:::aws-waf-logs-shop';
const KEEP_BLOCKED = {
  DefaultBehavior: 'DROP',
  Filters: [
    {
      Behavior: 'KEEP',
      Requirement: 'MEETS_ANY',
      Conditions: [{ ActionCondition: { Action: 'BLOCK' } }],
    },
  ],
} as const;

const header = (name: string) => ({ SingleHeader: { Name: name } });

/** With a member that no form shows. */
const STORED = {
  ResourceArn: ARN,
  LogDestinationConfigs: [LOG_GROUP],
  RedactedFields: [header('cookie')],
  LoggingFilter: KEEP_BLOCKED,
  LogScope: 'CUSTOMER',
  FutureSetting: { On: true },
} as unknown as LoggingConfiguration;

const LOADED = {
  destinationArn: LOG_GROUP,
  redactedFields: [header('cookie')],
  filter: KEEP_BLOCKED,
};

const store = (changes: object = {}) =>
  wafMock
    .on(GetLoggingConfigurationCommand)
    .resolves({ LoggingConfiguration: { ...STORED, ...changes } });
const storeNothing = () =>
  wafMock.on(GetLoggingConfigurationCommand).rejects(wafError('WAFNonexistentItemException'));
const sentConfigurations = () =>
  wafMock
    .commandCalls(PutLoggingConfigurationCommand)
    .map(({ args }) => args[0].input.LoggingConfiguration);

beforeEach(() => {
  wafMock.reset();
  firehoseMock.reset();
  wafMock.on(PutLoggingConfigurationCommand).resolves({});
  wafMock.on(GetWebACLCommand).resolves({
    LockToken: 'token',
    WebACL: { Id: '1', Name: 'shop', ARN, DefaultAction: {}, VisibilityConfig: undefined },
  });
  store();
});

describe('the logging of a web ACL', () => {
  it('should read it, and null when it is off', async () => {
    expect((await send('GET', PATH)).body).toEqual({ logging: LOADED });

    storeNothing();
    expect((await send('GET', PATH)).body).toEqual({ logging: null });
  });

  it('should turn it on', async () => {
    storeNothing();

    const settings = { destinationArn: BUCKET, redactedFields: [], filter: null };
    const { status } = await send('PUT', PATH, { settings, loaded: null });

    expect(status).toBe(204);
    expect(sentConfigurations()).toEqual([{ ResourceArn: ARN, LogDestinationConfigs: [BUCKET] }]);
  });

  it('should change one setting and keep the others, also one that no form shows', async () => {
    await send('PUT', PATH, { settings: { destinationArn: BUCKET }, loaded: LOADED });

    expect(sentConfigurations()).toEqual([{ ...STORED, LogDestinationConfigs: [BUCKET] }]);
  });

  it('should keep a redacted header that was added elsewhere', async () => {
    store({ RedactedFields: [header('cookie'), header('x-token')] });

    await send('PUT', PATH, {
      settings: { redactedFields: [header('cookie'), { Method: {} }] },
      loaded: LOADED,
    });

    expect(sentConfigurations()[0]?.RedactedFields).toEqual([
      header('cookie'),
      header('x-token'),
      { Method: {} },
    ]);
  });

  it('should refuse a save when the same setting was changed elsewhere', async () => {
    store({ LogDestinationConfigs: [`${LOG_GROUP}-other`] });

    const answer = await send('PUT', PATH, {
      settings: { destinationArn: BUCKET },
      loaded: LOADED,
    });

    expect(answer.status).toBe(409);
    expect(sentConfigurations()).toEqual([]);
  });

  it('should not turn it on again after somebody else turned it off', async () => {
    storeNothing();

    const answer = await send('PUT', PATH, { settings: { filter: null }, loaded: LOADED });

    expect(answer.status).toBe(409);
    expect(sentConfigurations()).toEqual([]);
  });

  it('should turn it off, also when it is off already', async () => {
    wafMock
      .on(DeleteLoggingConfigurationCommand, { ResourceArn: ARN })
      .rejects(wafError('WAFNonexistentItemException'));

    expect((await send('DELETE', PATH)).status).toBe(204);
  });
});

describe('the Firehose streams for logs', () => {
  it('should list the streams with the right name and say in which state they are', async () => {
    firehoseMock.on(ListDeliveryStreamsCommand).resolves({
      DeliveryStreamNames: ['aws-waf-logs-new', 'aws-waf-logs-shop', 'orders'],
      HasMoreDeliveryStreams: false,
    });
    const describeAs = (name: string, status: 'ACTIVE' | 'CREATING') =>
      firehoseMock.on(DescribeDeliveryStreamCommand, { DeliveryStreamName: name }).resolves({
        DeliveryStreamDescription: {
          DeliveryStreamName: name,
          DeliveryStreamARN: `arn:${name}`,
          DeliveryStreamStatus: status,
          DeliveryStreamType: 'DirectPut',
          VersionId: '1',
          Destinations: [],
          HasMoreDestinations: false,
        },
      });
    describeAs('aws-waf-logs-new', 'CREATING');
    describeAs('aws-waf-logs-shop', 'ACTIVE');

    const { body } = await send('GET', '/firehose-destinations');

    expect(body.firehoseDestinations).toEqual([
      { name: 'aws-waf-logs-new', arn: 'arn:aws-waf-logs-new', status: 'CREATING' },
      { name: 'aws-waf-logs-shop', arn: 'arn:aws-waf-logs-shop', status: 'ACTIVE' },
    ]);
  });
});
