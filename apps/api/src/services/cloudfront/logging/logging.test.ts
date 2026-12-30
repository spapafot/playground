import { CloudFrontClient, DeleteDistributionCommand } from '@aws-sdk/client-cloudfront';
import {
  CloudWatchLogsClient,
  CreateDeliveryCommand,
  DeleteDeliveryCommand,
  DeleteDeliveryDestinationCommand,
  DeleteDeliverySourceCommand,
  type Delivery,
  type DeliverySource,
  DescribeDeliveriesCommand,
  DescribeDeliveryDestinationsCommand,
  DescribeDeliverySourcesCommand,
  PutDeliveryDestinationCommand,
  PutDeliverySourceCommand,
  UpdateDeliveryConfigurationCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cloudFrontError,
  createTestRoutes,
  DISTRIBUTION_ARN,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
} from '../test-distribution.js';

const cloudFront = mockClient(CloudFrontClient);
const logs = mockClient(CloudWatchLogsClient);
const send = createTestRoutes();
const DISTRIBUTION = `/distributions/${DISTRIBUTION_ID}`;
const DELIVERIES = `${DISTRIBUTION}/log-deliveries`;
const OWN_SOURCE = `CreatedByCloudFront-${DISTRIBUTION_ID}`;
const ARN = 'arn:aws:logs:us-east-1:000000000000:delivery-destination:to-bucket';
const OWN_DESTINATION = `${OWN_SOURCE}-0a1b2c3d`;
const DEFAULT_PATH = '{region}/{distribution_id}/{yyyy}/{MM}/{dd}/{HH}/';

const settings = {
  fields: ['date', 'time', 'sc-status'],
  fieldDelimiter: '\t',
  suffixPath: DEFAULT_PATH,
  isHiveCompatible: false,
};
const stored: Delivery = {
  id: 'd1',
  deliverySourceName: OWN_SOURCE,
  deliveryDestinationArn: ARN,
  deliveryDestinationType: 'S3',
  recordFields: settings.fields,
  fieldDelimiter: '\t',
  s3DeliveryConfiguration: { suffixPath: DEFAULT_PATH, enableHiveCompatiblePath: false },
};
/** As Playground makes it: with a destination of its own. */
const ownDelivery: Delivery = {
  ...stored,
  id: 'd2',
  deliveryDestinationArn: ARN.replace('to-bucket', OWN_DESTINATION),
};
const otherDelivery: Delivery = { ...stored, id: 'd9', deliverySourceName: 'of-a-bus' };

/** Each list has a second page, where the entries of this distribution are. */
function mockDeliveries(deliveries = [stored], source: DeliverySource = { name: OWN_SOURCE }) {
  const other = { name: 'of-a-bus', resourceArns: ['arn:aws:events:us-east-1:0:event-bus/a'] };
  logs
    .on(DescribeDeliverySourcesCommand)
    .resolves({ deliverySources: [other], nextToken: 'more' })
    .on(DescribeDeliverySourcesCommand, { nextToken: 'more' })
    .resolves({ deliverySources: [{ resourceArns: [DISTRIBUTION_ARN], ...source }] })
    .on(DescribeDeliveriesCommand)
    .resolves({ deliveries: [otherDelivery], nextToken: 'more' })
    .on(DescribeDeliveriesCommand, { nextToken: 'more' })
    .resolves({ deliveries })
    .on(DescribeDeliveryDestinationsCommand)
    .resolves({ deliveryDestinations: [], nextToken: 'more' })
    .on(DescribeDeliveryDestinationsCommand, { nextToken: 'more' })
    .resolves({
      deliveryDestinations: [
        {
          name: 'to-bucket',
          arn: ARN,
          outputFormat: 'w3c',
          deliveryDestinationConfiguration: { destinationResourceArn: 'arn:aws:s3:::shop-logs/a' },
        },
        {
          name: OWN_DESTINATION,
          arn: ownDelivery.deliveryDestinationArn,
          outputFormat: 'json',
          deliveryDestinationConfiguration: { destinationResourceArn: 'arn:aws:s3:::shop-logs/b' },
        },
      ],
    });
}

function inputsOf(command: Parameters<typeof logs.commandCalls>[0]) {
  return logs.commandCalls(command).map((call) => call.args[0].input);
}

beforeEach(() => {
  cloudFront.reset();
  logs.reset();
  mockDistribution(cloudFront, fullConfig());
  mockDeliveries();
});

describe('the log destinations of a distribution', () => {
  it('should be read from every page, without those of other resources', async () => {
    mockDeliveries([stored, ownDelivery]);

    const { body } = await send('GET', DELIVERIES);

    expect(body.logDeliveries).toEqual([
      {
        id: 'd1',
        kind: 'S3',
        destinationArn: 'arn:aws:s3:::shop-logs/a',
        outputFormat: 'w3c',
        foreignDestinationName: 'to-bucket',
        ...settings,
      },
      {
        id: 'd2',
        kind: 'S3',
        destinationArn: 'arn:aws:s3:::shop-logs/b',
        outputFormat: 'json',
        foreignDestinationName: null,
        ...settings,
      },
    ]);
  });

  describe('when one is created', () => {
    const input = { ...settings, bucketName: 'shop-logs', prefix: 'site', outputFormat: 'plain' };

    beforeEach(() => {
      logs
        .on(PutDeliveryDestinationCommand)
        .resolves({ deliveryDestination: { arn: ARN } })
        .on(CreateDeliveryCommand)
        .resolves({ delivery: { id: 'd2' } });
    });

    it('should use the source that the distribution has', async () => {
      const { status, body } = await send('POST', DELIVERIES, input);

      expect(status).toBe(201);
      expect(body).toEqual({ logDelivery: { id: 'd2' } });
      expect(inputsOf(PutDeliverySourceCommand)).toEqual([]);
      expect(inputsOf(PutDeliveryDestinationCommand)).toEqual([
        {
          name: expect.stringMatching(new RegExp(`^${OWN_SOURCE}-[0-9a-f]{8}$`)),
          outputFormat: 'plain',
          deliveryDestinationConfiguration: {
            destinationResourceArn: 'arn:aws:s3:::shop-logs/site',
          },
        },
      ]);
      expect(inputsOf(CreateDeliveryCommand)).toEqual([
        {
          deliverySourceName: OWN_SOURCE,
          deliveryDestinationArn: ARN,
          recordFields: settings.fields,
          fieldDelimiter: '\t',
          s3DeliveryConfiguration: stored.s3DeliveryConfiguration,
        },
      ]);
    });

    it('should take the source and the destination back when the last step fails', async () => {
      logs
        .on(DescribeDeliverySourcesCommand)
        .resolves({ deliverySources: [] })
        .on(CreateDeliveryCommand)
        .rejects(cloudFrontError('ValidationException', 400, 'No such field'));

      const { status, body } = await send('POST', DELIVERIES, input);

      expect(status).toBe(400);
      expect(body.error.message).toBe('No such field');
      expect(inputsOf(PutDeliverySourceCommand)).toEqual([
        { name: OWN_SOURCE, resourceArn: DISTRIBUTION_ARN, logType: 'ACCESS_LOGS' },
      ]);
      expect(inputsOf(DeleteDeliveryDestinationCommand)).toHaveLength(1);
      expect(inputsOf(DeleteDeliverySourceCommand)).toEqual([{ name: OWN_SOURCE }]);
    });

    it('should name what could not be taken back', async () => {
      logs
        .on(CreateDeliveryCommand)
        .rejects(cloudFrontError('ValidationException', 400, 'No such field'))
        .on(DeleteDeliveryDestinationCommand)
        .rejects(new Error('Busy'));

      const { body } = await send('POST', DELIVERIES, input);

      expect(body.error.message).toMatch(
        /^No such field\. The delivery destination CreatedByCloudFront-\S+ was created and is still/,
      );
    });
  });

  describe('when one is changed', () => {
    const save = (body: unknown) => send('PUT', `${DELIVERIES}/d1`, body);

    it('should send only what the user changed', async () => {
      const { status } = await save({ ...settings, fieldDelimiter: ',', loaded: settings });

      expect(status).toBe(204);
      expect(inputsOf(UpdateDeliveryConfigurationCommand)).toEqual([
        { id: 'd1', fieldDelimiter: ',' },
      ]);
    });

    it('should send the path with the Hive choice, because they are stored together', async () => {
      await save({ ...settings, isHiveCompatible: true, loaded: settings });

      expect(inputsOf(UpdateDeliveryConfigurationCommand)).toEqual([
        {
          id: 'd1',
          s3DeliveryConfiguration: { suffixPath: DEFAULT_PATH, enableHiveCompatiblePath: true },
        },
      ]);
    });

    it('should keep a field that was added elsewhere', async () => {
      const loaded = { ...settings, fields: ['date', 'time'] };

      await save({ ...loaded, fields: ['date', 'time', 'c-ip'], loaded });

      expect(inputsOf(UpdateDeliveryConfigurationCommand)).toEqual([
        { id: 'd1', recordFields: ['date', 'time', 'sc-status', 'c-ip'] },
      ]);
    });

    it('should refuse a setting that was changed elsewhere, too', async () => {
      const loaded = { ...settings, suffixPath: 'old/' };

      const { status } = await save({ ...loaded, suffixPath: 'new/', loaded });

      expect(status).toBe(409);
      expect(inputsOf(UpdateDeliveryConfigurationCommand)).toEqual([]);
    });

    it('should not touch the delivery of another resource', async () => {
      const { status } = await send('PUT', `${DELIVERIES}/d9`, { ...settings, loaded: settings });

      expect(status).toBe(404);
    });
  });

  describe('when one is deleted', () => {
    it('should delete the delivery and then its destination', async () => {
      expect((await send('DELETE', `${DELIVERIES}/d1`)).status).toBe(204);

      expect(inputsOf(DeleteDeliveryCommand)).toEqual([{ id: 'd1' }]);
      expect(inputsOf(DeleteDeliveryDestinationCommand)).toEqual([{ name: 'to-bucket' }]);
      expect(inputsOf(DeleteDeliverySourceCommand)).toEqual([]);
    });

    it('should keep a destination that another delivery uses', async () => {
      logs
        .on(DeleteDeliveryDestinationCommand)
        .rejects(cloudFrontError('ConflictException', 400, 'In use'));

      expect((await send('DELETE', `${DELIVERIES}/d1`)).status).toBe(204);
      expect(inputsOf(CreateDeliveryCommand)).toEqual([]);
    });

    it('should connect it again when the destination could not be deleted', async () => {
      logs
        .on(DeleteDeliveryDestinationCommand)
        .rejects(cloudFrontError('ServiceUnavailableException', 503, 'Try again'));

      expect((await send('DELETE', `${DELIVERIES}/d1`)).status).toBeGreaterThanOrEqual(500);

      expect(inputsOf(CreateDeliveryCommand)).toMatchObject([
        { deliverySourceName: OWN_SOURCE, deliveryDestinationArn: ARN, fieldDelimiter: '\t' },
      ]);
    });
  });

  describe('when the distribution is deleted', () => {
    it('should go with it', async () => {
      mockDeliveries([ownDelivery]);

      expect((await send('DELETE', DISTRIBUTION)).status).toBe(204);

      expect(inputsOf(DeleteDeliveryCommand)).toEqual([{ id: 'd2' }]);
      expect(inputsOf(DeleteDeliveryDestinationCommand)).toEqual([{ name: OWN_DESTINATION }]);
      expect(inputsOf(DeleteDeliverySourceCommand)).toEqual([{ name: OWN_SOURCE }]);
    });

    it('should leave those that were made elsewhere, and the source that they use', async () => {
      mockDeliveries([stored, ownDelivery]);
      logs
        .on(DeleteDeliverySourceCommand)
        .rejects(cloudFrontError('ConflictException', 400, 'In use'));

      expect((await send('DELETE', DISTRIBUTION)).status).toBe(204);

      expect(inputsOf(DeleteDeliveryCommand)).toEqual([{ id: 'd2' }]);
      expect(inputsOf(DeleteDeliveryDestinationCommand)).toEqual([{ name: OWN_DESTINATION }]);
    });

    it('should leave a destination whose name only begins like one of Playground', async () => {
      mockDeliveries([stored]);
      const name = `${OWN_SOURCE}-backup`;
      logs.on(DescribeDeliveryDestinationsCommand).resolves({
        deliveryDestinations: [{ name, arn: ARN }],
      });
      logs.on(DescribeDeliveryDestinationsCommand, { nextToken: 'more' }).resolves({});

      const { body } = await send('GET', DELIVERIES);
      expect(body.logDeliveries).toMatchObject([{ foreignDestinationName: name }]);
      expect((await send('DELETE', DISTRIBUTION)).status).toBe(204);

      expect(inputsOf(DeleteDeliveryCommand)).toEqual([]);
      expect(inputsOf(DeleteDeliveryDestinationCommand)).toEqual([]);
    });

    it('should go also from a source that was made elsewhere, which stays', async () => {
      const deliverySourceName = 'by-hand';
      mockDeliveries(
        [
          { ...stored, deliverySourceName },
          { ...ownDelivery, deliverySourceName },
        ],
        { name: deliverySourceName },
      );

      expect((await send('DELETE', DISTRIBUTION)).status).toBe(204);

      expect(inputsOf(DeleteDeliveryCommand)).toEqual([{ id: 'd2' }]);
      expect(inputsOf(DeleteDeliveryDestinationCommand)).toEqual([{ name: OWN_DESTINATION }]);
      expect(inputsOf(DeleteDeliverySourceCommand)).toEqual([]);
    });

    it('should stay when the distribution stays', async () => {
      cloudFront
        .on(DeleteDistributionCommand)
        .rejects(cloudFrontError('DistributionNotDisabled', 409));

      expect((await send('DELETE', DISTRIBUTION)).status).toBe(409);
      expect(inputsOf(DeleteDeliveryCommand)).toEqual([]);
    });

    it('should say that the distribution is gone when they could not be deleted', async () => {
      mockDeliveries([ownDelivery]);
      logs.on(DeleteDeliveryCommand).rejects(new Error('Busy'));

      const { body } = await send('DELETE', DISTRIBUTION);

      expect(body.error.message).toMatch(/^The distribution was deleted\. .+ Busy/);
    });
  });
});

describe('the legacy logging of a distribution', () => {
  const save = (body: unknown) => send('PUT', `${DISTRIBUTION}/legacy-logging`, body);
  const opened = async () => (await send('GET', DISTRIBUTION)).body.distribution.legacyLogging;

  it('should change nothing else', async () => {
    const loaded = await opened();
    expect(loaded.isEnabled).toBe(true);

    const { status } = await save({ ...loaded, prefix: 'new/', loaded });

    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([
      { ...fullConfig(), Logging: { ...fullConfig().Logging, Prefix: 'new/' } },
    ]);
  });

  it('should refuse a prefix for another bucket than the user saw', async () => {
    const loaded = { ...(await opened()), bucket: 'old.s3.amazonaws.com' };

    expect((await save({ ...loaded, prefix: 'new/', loaded })).status).toBe(409);
    expect(
      (await save({ ...loaded, includesCookies: !loaded.includesCookies, loaded })).status,
    ).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.Logging?.Bucket).toBe(fullConfig().Logging?.Bucket);
  });

  it('should refuse a change of the cookies alone when it was switched off elsewhere', async () => {
    const loaded = await opened();
    const off = { Enabled: false, Bucket: '', Prefix: '', IncludeCookies: true };
    mockDistribution(cloudFront, { ...fullConfig(), Logging: off });

    const edit = { ...loaded, includesCookies: !loaded.includesCookies };

    expect((await save({ ...edit, loaded })).status).toBe(409);
    expect(savedConfigs(cloudFront)).toEqual([]);
    const reopened = await opened();
    expect((await save({ ...edit, loaded: reopened })).status).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.Logging).toMatchObject({
      Enabled: true,
      Bucket: fullConfig().Logging?.Bucket,
    });
  });

  it('should be off for a distribution without the setting', async () => {
    mockDistribution(cloudFront, { ...fullConfig(), Logging: undefined });

    expect(await opened()).toEqual({
      isEnabled: false,
      bucket: '',
      prefix: '',
      includesCookies: false,
    });
  });
});
