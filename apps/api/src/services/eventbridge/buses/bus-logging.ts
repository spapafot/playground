import { createHash } from 'node:crypto';
import {
  type CloudWatchLogsClient,
  CreateDeliveryCommand,
  DeleteDeliveryCommand,
  DeleteDeliveryDestinationCommand,
  DeleteDeliverySourceCommand,
  type Delivery,
  paginateDescribeDeliveries,
  paginateDescribeDeliveryDestinations,
  paginateDescribeDeliverySources,
  PutDeliveryDestinationCommand,
  PutDeliverySourceCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import type { IncludeDetail, Level, LogConfig } from '@aws-sdk/client-eventbridge';
import { z } from 'zod';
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

export type BusLoggingInput = z.infer<typeof busLoggingSchema>;

export interface BusLogging {
  level: Level;
  includesDetail: boolean;
  /** Null when the records go to no CloudWatch log group. */
  logGroupName: string | null;
}

interface BusDelivery {
  delivery: Delivery;
  logType: string | undefined;
  logGroupName: string | null;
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

async function findLogGroupName(
  client: CloudWatchLogsClient,
  destinationArn: string | undefined,
): Promise<string | null> {
  for await (const page of paginateDescribeDeliveryDestinations({ client }, {})) {
    const destination = page.deliveryDestinations?.find(({ arn }) => arn === destinationArn);
    if (destination) {
      return logGroupNameFromArn(
        destination.deliveryDestinationConfiguration?.destinationResourceArn,
      );
    }
  }
  return null;
}

/** The delivery that carries the records of the bus to a log group. A bus can have one. */
async function findBusDelivery(
  context: EventBridgeContext,
  busArn: string,
): Promise<BusDelivery | null> {
  const client = context.logs();
  const logTypes = new Map<string, string | undefined>();
  for await (const page of paginateDescribeDeliverySources({ client }, {})) {
    for (const source of page.deliverySources ?? []) {
      if (source.name && source.resourceArns?.includes(busArn)) {
        logTypes.set(source.name, source.logType);
      }
    }
  }
  if (logTypes.size === 0) return null;
  for await (const page of paginateDescribeDeliveries({ client }, {})) {
    const delivery = page.deliveries?.find(
      ({ deliverySourceName, deliveryDestinationType }) =>
        deliveryDestinationType === LOG_GROUP_DESTINATION && logTypes.has(deliverySourceName ?? ''),
    );
    if (delivery) {
      return {
        delivery,
        logType: logTypes.get(delivery.deliverySourceName ?? ''),
        logGroupName: await findLogGroupName(client, delivery.deliveryDestinationArn),
      };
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
    logGroupName: (await findBusDelivery(context, busArn))?.logGroupName ?? null,
  };
}

async function removeDelivery(
  client: CloudWatchLogsClient,
  { id, deliverySourceName, deliveryDestinationArn }: Delivery,
): Promise<void> {
  await client.send(new DeleteDeliveryCommand({ id }));
  // A source or a destination that someone else named may serve other deliveries too
  if (!deliverySourceName?.startsWith(DELIVERY_NAME_PREFIX)) return;
  await client.send(new DeleteDeliverySourceCommand({ name: deliverySourceName }));
  if (deliveryDestinationArn?.endsWith(`:${deliverySourceName}`)) {
    await client.send(new DeleteDeliveryDestinationCommand({ name: deliverySourceName }));
  }
}

/** Stops sending the records of the bus to a log group. The group and its events stay. */
export async function removeBusLogDelivery(
  context: EventBridgeContext,
  busArn: string,
): Promise<void> {
  const current = await findBusDelivery(context, busArn);
  if (current) await removeDelivery(context.logs(), current.delivery);
}

/**
 * A bus only writes records. Where they go is a delivery in CloudWatch Logs from the bus to a
 * log group, which the console creates together with the bus.
 */
export async function setBusLogDelivery(
  context: EventBridgeContext,
  busArn: string,
  logging: BusLoggingInput | undefined,
): Promise<void> {
  const client = context.logs();
  const current = await findBusDelivery(context, busArn);
  const isUnchanged =
    logging !== undefined &&
    current?.logGroupName === logging.logGroupName &&
    current.logType === logTypeOf(logging.level);
  if (isUnchanged) return;
  if (current) await removeDelivery(client, current.delivery);
  if (!logging) return;

  const name = deliveryName(busArn);
  await ensureLogGroup(context, logging.logGroupName);
  await client.send(
    new PutDeliverySourceCommand({
      name,
      resourceArn: busArn,
      logType: logTypeOf(logging.level),
    }),
  );
  const { deliveryDestination } = await client.send(
    new PutDeliveryDestinationCommand({
      name,
      deliveryDestinationConfiguration: {
        destinationResourceArn: await logGroupArn(context, logging.logGroupName),
      },
    }),
  );
  await client.send(
    new CreateDeliveryCommand({
      deliverySourceName: name,
      deliveryDestinationArn: deliveryDestination?.arn,
    }),
  );
}
