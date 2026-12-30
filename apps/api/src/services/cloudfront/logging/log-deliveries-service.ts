import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { type CloudFrontClient, GetDistributionCommand } from '@aws-sdk/client-cloudfront';
import {
  type CloudWatchLogsClient,
  CreateDeliveryCommand,
  DeleteDeliveryCommand,
  DeleteDeliveryDestinationCommand,
  DeleteDeliverySourceCommand,
  type Delivery,
  type DeliveryDestination,
  type OutputFormat,
  paginateDescribeDeliveries,
  paginateDescribeDeliveryDestinations,
  paginateDescribeDeliverySources,
  PutDeliveryDestinationCommand,
  PutDeliverySourceCommand,
  UpdateDeliveryConfigurationCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
import { missingPartError } from '../cloudfront-errors.js';
import { mergeChanges } from '../merge-changes.js';

export interface LogDeliverySettings {
  fields: string[];
  /** Nothing for JSON and Parquet. */
  fieldDelimiter: string;
  /** The folders below the prefix of the bucket. Empty for the default of CloudWatch Logs. */
  suffixPath: string;
  isHiveCompatible: boolean;
}

export interface LogDeliveryDto extends LogDeliverySettings {
  id: string;
  /** "S3", "CWL" for a log group or "FH" for a Firehose stream. */
  kind: string;
  /** The ARN of the bucket, with "/<prefix>" when it has one, of the log group or the stream. */
  destinationArn: string;
  outputFormat: string | null;
  /**
   * The delivery destination in CloudWatch Logs when it was made elsewhere. It goes with the
   * delivery, unless another one uses it.
   */
  foreignDestinationName: string | null;
}

export interface CreateLogDeliveryInput extends LogDeliverySettings {
  bucketName: string;
  prefix: string;
  outputFormat: OutputFormat;
}

interface StoredDelivery {
  delivery: Delivery;
  destination: DeliveryDestination | undefined;
}

const LOG_TYPE = 'ACCESS_LOGS';
/** As the console names the sources and destinations that it makes. */
const NAME_PREFIX = 'CreatedByCloudFront';
const RANDOM_LENGTH = 8;
const RANDOM_PATTERN = new RegExp(`^[0-9a-f]{${RANDOM_LENGTH}}$`);
const BY_HAND = 'Delete it by hand with the API of CloudWatch Logs.';

function sourceNameOf(distributionId: string): string {
  return `${NAME_PREFIX}-${distributionId}`;
}

/** Playground makes a destination of its own for each delivery, so its name tells for both. */
function isMadeHere(distributionId: string, destination: DeliveryDestination | undefined): boolean {
  const { name = '' } = destination ?? {};
  const prefix = `${sourceNameOf(distributionId)}-`;
  return name.startsWith(prefix) && RANDOM_PATTERN.test(name.slice(prefix.length));
}

/** The answer to the delete of a source or a destination that another delivery uses. */
function isInUse(error: unknown): boolean {
  return (error as Error | undefined)?.name === 'ConflictException';
}

async function unlessInUse(remove: () => Promise<unknown>): Promise<void> {
  try {
    await remove();
  } catch (error) {
    if (!isInUse(error)) throw error;
  }
}

function toSettings({
  recordFields = [],
  fieldDelimiter = '',
  s3DeliveryConfiguration,
}: Delivery): LogDeliverySettings {
  return {
    fields: recordFields,
    fieldDelimiter,
    suffixPath: s3DeliveryConfiguration?.suffixPath ?? '',
    isHiveCompatible: s3DeliveryConfiguration?.enableHiveCompatiblePath ?? false,
  };
}

function toLogDelivery(
  distributionId: string,
  { delivery, destination }: StoredDelivery,
): LogDeliveryDto {
  return {
    id: delivery.id ?? '',
    kind: delivery.deliveryDestinationType ?? '',
    destinationArn:
      destination?.deliveryDestinationConfiguration?.destinationResourceArn ??
      delivery.deliveryDestinationArn ??
      '',
    outputFormat: destination?.outputFormat ?? null,
    foreignDestinationName: isMadeHere(distributionId, destination)
      ? null
      : (destination?.name ?? null),
    ...toSettings(delivery),
  };
}

/** Members that are left out stay as they are, or get the default in a new delivery. */
function toDeliveryMembers(settings: LogDeliverySettings, before?: LogDeliverySettings) {
  const { fields, fieldDelimiter, suffixPath, isHiveCompatible } = settings;
  const hasSamePath =
    before?.suffixPath === suffixPath && before.isHiveCompatible === isHiveCompatible;
  return {
    ...(!isDeepStrictEqual(before?.fields, fields) && { recordFields: fields }),
    ...(before?.fieldDelimiter !== fieldDelimiter && { fieldDelimiter }),
    ...(!hasSamePath && {
      s3DeliveryConfiguration: { suffixPath, enableHiveCompatiblePath: isHiveCompatible },
    }),
  };
}

/**
 * Where the access logs of a distribution go. A distribution has one source in CloudWatch Logs,
 * and a delivery connects it to each destination.
 */
export function createLogDeliveriesService(
  getClient: () => CloudFrontClient,
  getLogs: () => CloudWatchLogsClient,
) {
  async function findSourceName(distributionId: string): Promise<string | undefined> {
    for await (const page of paginateDescribeDeliverySources({ client: getLogs() }, {})) {
      const source = page.deliverySources?.find(({ resourceArns }) =>
        resourceArns?.some((arn) => arn.endsWith(`:distribution/${distributionId}`)),
      );
      if (source) return source.name;
    }
    return undefined;
  }

  async function listStored(sourceName: string | undefined): Promise<StoredDelivery[]> {
    if (!sourceName) return [];
    const client = getLogs();
    const deliveries: Delivery[] = [];
    for await (const page of paginateDescribeDeliveries({ client }, {})) {
      deliveries.push(
        ...(page.deliveries ?? []).filter((entry) => entry.deliverySourceName === sourceName),
      );
    }
    if (deliveries.length === 0) return [];
    const destinations = new Map<string | undefined, DeliveryDestination>();
    for await (const page of paginateDescribeDeliveryDestinations({ client }, {})) {
      for (const entry of page.deliveryDestinations ?? []) destinations.set(entry.arn, entry);
    }
    return deliveries.map((delivery) => ({
      delivery,
      destination: destinations.get(delivery.deliveryDestinationArn),
    }));
  }

  async function listLogDeliveries(distributionId: string): Promise<LogDeliveryDto[]> {
    const stored = await listStored(await findSourceName(distributionId));
    return stored.map((entry) => toLogDelivery(distributionId, entry));
  }

  async function readStored(distributionId: string, deliveryId: string): Promise<StoredDelivery> {
    const stored = (await listStored(await findSourceName(distributionId))).find(
      ({ delivery }) => delivery.id === deliveryId,
    );
    if (!stored) throw missingPartError(`The log destination ${deliveryId} does not exist.`);
    return stored;
  }

  /** The name of the source, which the first delivery of a distribution makes. */
  async function ensureSource(distributionId: string, onFailure: OnFailure): Promise<string> {
    const existing = await findSourceName(distributionId);
    if (existing) return existing;
    const { Distribution: distribution } = await getClient().send(
      new GetDistributionCommand({ Id: distributionId }),
    );
    const name = sourceNameOf(distributionId);
    await getLogs().send(
      new PutDeliverySourceCommand({ name, resourceArn: distribution?.ARN, logType: LOG_TYPE }),
    );
    onFailure(
      // Somebody else may have used it in the meantime
      () => unlessInUse(() => getLogs().send(new DeleteDeliverySourceCommand({ name }))),
      `The delivery source ${name} was created and is still there.`,
    );
    return name;
  }

  async function createLogDelivery(
    distributionId: string,
    { bucketName, prefix, outputFormat, ...settings }: CreateLogDeliveryInput,
  ): Promise<{ id: string }> {
    return withReportedRollback(BY_HAND, async (onFailure) => {
      const deliverySourceName = await ensureSource(distributionId, onFailure);
      const random = randomUUID().slice(0, RANDOM_LENGTH);
      const name = `${sourceNameOf(distributionId)}-${random}`;
      const { deliveryDestination } = await getLogs().send(
        new PutDeliveryDestinationCommand({
          name,
          outputFormat,
          deliveryDestinationConfiguration: {
            destinationResourceArn: `arn:aws:s3:::${bucketName}${prefix && `/${prefix}`}`,
          },
        }),
      );
      onFailure(
        () => getLogs().send(new DeleteDeliveryDestinationCommand({ name })),
        `The delivery destination ${name} was created and is still there.`,
      );
      const { delivery } = await getLogs().send(
        new CreateDeliveryCommand({
          deliverySourceName,
          deliveryDestinationArn: deliveryDestination?.arn,
          ...toDeliveryMembers(settings),
        }),
      );
      return { id: delivery?.id ?? '' };
    });
  }

  async function updateLogDelivery(
    distributionId: string,
    deliveryId: string,
    { loaded, ...edited }: LogDeliverySettings & { loaded?: LogDeliverySettings },
  ): Promise<void> {
    const { delivery } = await readStored(distributionId, deliveryId);
    const current = toSettings(delivery);
    const settings = mergeChanges(
      `The log destination ${deliveryId}`,
      { current, edited, loaded },
      { lists: ['fields'] },
    );
    const members = toDeliveryMembers(settings, current);
    if (Object.keys(members).length === 0) return;
    await getLogs().send(new UpdateDeliveryConfigurationCommand({ id: deliveryId, ...members }));
  }

  /** The destination goes too, as in the console, unless another delivery uses it. */
  async function removeStored({ delivery, destination }: StoredDelivery): Promise<void> {
    await withReportedRollback('The logs are no longer delivered.', async (onFailure) => {
      const { id, deliverySourceName, deliveryDestinationArn, tags } = delivery;
      await getLogs().send(new DeleteDeliveryCommand({ id }));
      onFailure(() =>
        getLogs().send(
          new CreateDeliveryCommand({
            deliverySourceName,
            deliveryDestinationArn,
            tags,
            ...toDeliveryMembers(toSettings(delivery)),
          }),
        ),
      );
      const name = destination?.name;
      if (!name) return;
      await unlessInUse(() => getLogs().send(new DeleteDeliveryDestinationCommand({ name })));
    });
  }

  async function deleteLogDelivery(distributionId: string, deliveryId: string): Promise<void> {
    await removeStored(await readStored(distributionId, deliveryId));
  }

  /**
   * For a distribution that is gone, because no page shows its deliveries any more. What was made
   * elsewhere stays with whoever made it, also a source of Playground that such a delivery uses.
   */
  async function deleteOwnLogDeliveries(distributionId: string): Promise<void> {
    const name = await findSourceName(distributionId);
    for (const stored of await listStored(name)) {
      if (isMadeHere(distributionId, stored.destination)) await removeStored(stored);
    }
    if (name !== sourceNameOf(distributionId)) return;
    await unlessInUse(() => getLogs().send(new DeleteDeliverySourceCommand({ name })));
  }

  return {
    listLogDeliveries,
    createLogDelivery,
    updateLogDelivery,
    deleteLogDelivery,
    deleteOwnLogDeliveries,
  };
}

export type LogDeliveriesService = ReturnType<typeof createLogDeliveriesService>;
