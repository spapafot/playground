import { createHash } from 'node:crypto';
import {
  type CloudWatchLogsClient,
  CreateDeliveryCommand,
  DeleteDeliveryCommand,
  DeleteDeliveryDestinationCommand,
  DeleteDeliverySourceCommand,
  type Delivery,
  type DeliveryDestination,
  type DeliverySource,
  paginateDescribeDeliveries,
  paginateDescribeDeliveryDestinations,
  paginateDescribeDeliverySources,
  PutDeliveryDestinationCommand,
  PutDeliverySourceCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import type { IncludeDetail, Level, LogConfig } from '@aws-sdk/client-eventbridge';
import { z } from 'zod';
import type { OnFailure } from '../../shared/with-rollback.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { ensureLogGroup, logGroupArn, logGroupNameFromArn } from '../targets/log-group.js';

const LOG_GROUP_DESTINATION = 'CWL';
const DELIVERY_NAME_PREFIX = 'EventBusLogs-';
const MAX_READABLE_NAME_LENGTH = 30;
const NAME_HASH_LENGTH = 8;

export const busLoggingSchema = z.object({
  level: z.enum(['ERROR', 'INFO', 'TRACE']),
  includesDetail: z.boolean(),
  logGroupName: z
    .string()
    .regex(/^[\w./#-]{1,512}$/, 'Log group names use letters, numbers and . _ - / #'),
});

/** Without a log group, the records keep going where they go now. */
export const busLoggingChangeSchema = busLoggingSchema.partial({ logGroupName: true });

export type BusLoggingInput = z.infer<typeof busLoggingChangeSchema>;

export interface BusLogging {
  level: Exclude<Level, 'OFF'>;
  includesDetail: boolean;
  /** Null when the records go to no CloudWatch log group. */
  logGroupName: string | null;
}

interface BusDelivery {
  delivery: Delivery;
  source: DeliverySource;
  destination: DeliveryDestination | null;
}

/** Both members are always sent, because the service refuses one without the other. */
export function toLogConfig(logging: BusLoggingInput | undefined): LogConfig {
  const includeDetail: IncludeDetail = logging?.includesDetail ? 'FULL' : 'NONE';
  return { Level: logging?.level ?? 'OFF', IncludeDetail: includeDetail };
}

/** Delivery names allow fewer characters than bus names, so the hash keeps two buses apart. */
function deliveryName(busArn: string): string {
  const busName = busArn.slice(busArn.lastIndexOf('/') + 1);
  const readable = busName.replaceAll(/[^A-Za-z0-9-]/g, '-').slice(0, MAX_READABLE_NAME_LENGTH);
  const hash = createHash('sha256').update(busArn).digest('hex').slice(0, NAME_HASH_LENGTH);
  return `${DELIVERY_NAME_PREFIX}${readable}-${hash}`;
}

/** The records at INFO and TRACE include the errors. */
function logTypeOf(level: Level): string {
  return level === 'ERROR' ? 'ERROR_LOGS' : 'INFO_LOGS';
}

async function findDestination(
  client: CloudWatchLogsClient,
  destinationArn: string | undefined,
): Promise<DeliveryDestination | null> {
  for await (const page of paginateDescribeDeliveryDestinations({ client }, {})) {
    const destination = page.deliveryDestinations?.find(({ arn }) => arn === destinationArn);
    if (destination) return destination;
  }
  return null;
}

function logGroupNameOf(delivery: BusDelivery | null): string | null {
  return logGroupNameFromArn(
    delivery?.destination?.deliveryDestinationConfiguration?.destinationResourceArn,
  );
}

/** The delivery that carries the records of the bus to a log group. A bus can have one. */
async function findBusDelivery(
  context: EventBridgeContext,
  busArn: string,
): Promise<BusDelivery | null> {
  const client = context.logs();
  const sources = new Map<string, DeliverySource>();
  for await (const page of paginateDescribeDeliverySources({ client }, {})) {
    for (const source of page.deliverySources ?? []) {
      if (source.name && source.resourceArns?.includes(busArn)) {
        sources.set(source.name, source);
      }
    }
  }
  if (sources.size === 0) return null;
  for await (const page of paginateDescribeDeliveries({ client }, {})) {
    const delivery = page.deliveries?.find(
      ({ deliverySourceName, deliveryDestinationType }) =>
        deliveryDestinationType === LOG_GROUP_DESTINATION && sources.has(deliverySourceName ?? ''),
    );
    const source = sources.get(delivery?.deliverySourceName ?? '');
    if (delivery && source) {
      const destination = await findDestination(client, delivery.deliveryDestinationArn);
      return { delivery, source, destination };
    }
  }
  return null;
}

export async function getBusLogging(
  context: EventBridgeContext,
  busArn: string,
  config: LogConfig | undefined,
): Promise<BusLogging | null> {
  if (!config?.Level || config.Level === 'OFF') return null;
  return {
    level: config.Level,
    includesDetail: config.IncludeDetail === 'FULL',
    logGroupName: logGroupNameOf(await findBusDelivery(context, busArn)),
  };
}

/** Registers how to put back what it deletes. */
async function removeDelivery(
  client: CloudWatchLogsClient,
  busArn: string,
  { delivery, source, destination }: BusDelivery,
  onFailure: OnFailure,
): Promise<void> {
  const { id, deliverySourceName, deliveryDestinationArn } = delivery;
  await client.send(new DeleteDeliveryCommand({ id }));
  onFailure(() =>
    client.send(
      new CreateDeliveryCommand({
        deliverySourceName,
        deliveryDestinationArn,
        recordFields: delivery.recordFields,
        fieldDelimiter: delivery.fieldDelimiter || undefined,
        tags: delivery.tags,
      }),
    ),
  );
  // A source or a destination that someone else named may serve other deliveries too
  if (!deliverySourceName?.startsWith(DELIVERY_NAME_PREFIX)) return;
  await client.send(new DeleteDeliverySourceCommand({ name: deliverySourceName }));
  onFailure(() =>
    client.send(
      new PutDeliverySourceCommand({
        name: deliverySourceName,
        resourceArn: busArn,
        logType: source.logType,
        tags: source.tags,
      }),
    ),
  );
  if (deliveryDestinationArn?.endsWith(`:${deliverySourceName}`)) {
    await client.send(new DeleteDeliveryDestinationCommand({ name: deliverySourceName }));
    onFailure(() =>
      client.send(
        new PutDeliveryDestinationCommand({
          name: deliverySourceName,
          outputFormat: destination?.outputFormat,
          deliveryDestinationConfiguration: destination?.deliveryDestinationConfiguration,
          tags: destination?.tags,
        }),
      ),
    );
  }
}

/** Stops sending the records of the bus to a log group. The group and its events stay. */
export async function removeBusLogDelivery(
  context: EventBridgeContext,
  busArn: string,
): Promise<void> {
  const current = await findBusDelivery(context, busArn);
  // The bus is gone, so there is nothing to put back
  if (current) await removeDelivery(context.logs(), busArn, current, () => undefined);
}

/**
 * A bus only writes records. Where they go is a delivery in CloudWatch Logs from the bus to a
 * log group, which the console creates together with the bus. The old delivery has to go first, as
 * a bus can have one, so every step registers how to undo it.
 */
export async function setBusLogDelivery(
  context: EventBridgeContext,
  busArn: string,
  logging: BusLoggingInput | undefined,
  onFailure: OnFailure,
): Promise<void> {
  // Without a log group, the records go to a place that Playground doesn't manage
  if (logging && !logging.logGroupName) return;
  const client = context.logs();
  const current = await findBusDelivery(context, busArn);
  const isUnchanged =
    logging !== undefined &&
    logGroupNameOf(current) === logging.logGroupName &&
    current?.source.logType === logTypeOf(logging.level);
  if (isUnchanged) return;
  if (logging?.logGroupName) await ensureLogGroup(context, logging.logGroupName);
  if (current) await removeDelivery(client, busArn, current, onFailure);
  if (!logging?.logGroupName) return;

  const name = deliveryName(busArn);
  await client.send(
    new PutDeliverySourceCommand({
      name,
      resourceArn: busArn,
      logType: logTypeOf(logging.level),
    }),
  );
  onFailure(() => client.send(new DeleteDeliverySourceCommand({ name })));
  const { deliveryDestination } = await client.send(
    new PutDeliveryDestinationCommand({
      name,
      deliveryDestinationConfiguration: {
        destinationResourceArn: await logGroupArn(context, logging.logGroupName),
      },
    }),
  );
  onFailure(() => client.send(new DeleteDeliveryDestinationCommand({ name })));
  const { delivery } = await client.send(
    new CreateDeliveryCommand({
      deliverySourceName: name,
      deliveryDestinationArn: deliveryDestination?.arn,
      // A choice of fields was made for the bus, not for the log group
      recordFields: current?.delivery.recordFields,
    }),
  );
  onFailure(() => client.send(new DeleteDeliveryCommand({ id: delivery?.id })));
}
