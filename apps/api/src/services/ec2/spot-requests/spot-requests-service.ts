import {
  CancelSpotFleetRequestsCommand,
  CancelSpotInstanceRequestsCommand,
  DescribeSpotFleetInstancesCommand,
  DescribeSpotFleetRequestHistoryCommand,
  type EC2Client,
  type HistoryRecord,
  ModifySpotFleetRequestCommand,
  paginateDescribeSpotFleetRequests,
  paginateDescribeSpotInstanceRequests,
  type SpotFleetRequestConfig,
  type SpotInstanceRequest,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import { withSharedVolumesKept } from '../instances/shared-volumes.js';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';

const HTTP_BAD_REQUEST = 400;
const FLEET_ID_PREFIX = 'sfr-';
const HISTORY_START = new Date(0);

export interface SpotFleetChange {
  targetCapacity?: number;
  /** Whether to terminate the instances above a lower target capacity. */
  terminateExcess?: boolean;
}

export interface SpotFleetSettings {
  targetCapacity: number;
  fulfilledCapacity: number;
  allocationStrategy: string | null;
  iamFleetRole: string | null;
  validFrom: string | null;
  validUntil: string | null;
  terminateOnExpiry: boolean;
  maxTotalPrice: string | null;
  excessCapacityTermination: string | null;
  launchTemplates: Array<{ launchTemplateId: string; version: string | null }>;
  imageIds: string[];
  subnetIds: string[];
}

export interface SpotInstanceSettings {
  instanceId: string | null;
  maxPrice: string | null;
  imageId: string | null;
  availabilityZone: string | null;
  platform: string | null;
  validUntil: string | null;
}

/** A Spot Fleet request or a Spot Instance request; the console lists them in one table. */
export interface SpotRequest {
  requestId: string;
  name: string | null;
  state: string | null;
  statusCode: string | null;
  statusMessage: string | null;
  instanceTypes: string[];
  /** maintain or request for a fleet, persistent or one-time for an instance. */
  persistence: string | null;
  interruptionBehavior: string | null;
  createdTime: string | null;
  tags: Ec2Tag[];
  /** Exactly one of the two is set. */
  fleet: SpotFleetSettings | null;
  instance: SpotInstanceSettings | null;
}

export interface SpotFleetInstance {
  instanceId: string;
  instanceType: string | null;
  spotRequestId: string | null;
  health: string | null;
}

export interface SpotFleetEvent {
  timestamp: string | null;
  eventType: string | null;
  eventSubType: string | null;
  description: string | null;
  instanceId: string | null;
}

export interface CancelSpotRequestsInput {
  requestIds: string[];
  terminateInstances: boolean;
}

function unique(values: ReadonlyArray<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

export function toFleetRequest(request: SpotFleetRequestConfig): SpotRequest {
  const config = request.SpotFleetRequestConfig;
  const specifications = config?.LaunchSpecifications ?? [];
  const templates = config?.LaunchTemplateConfigs ?? [];
  const overrides = templates.flatMap((template) => template.Overrides ?? []);
  return {
    requestId: request.SpotFleetRequestId ?? '',
    name: nameFromTags(request.Tags),
    state: request.SpotFleetRequestState ?? null,
    statusCode: request.ActivityStatus ?? null,
    statusMessage: null,
    instanceTypes: unique([...specifications, ...overrides].map((pool) => pool.InstanceType)),
    persistence: config?.Type ?? null,
    interruptionBehavior: config?.InstanceInterruptionBehavior ?? null,
    createdTime: toIsoTime(request.CreateTime),
    tags: toTags(request.Tags),
    fleet: {
      targetCapacity: config?.TargetCapacity ?? 0,
      fulfilledCapacity: config?.FulfilledCapacity ?? 0,
      allocationStrategy: config?.AllocationStrategy ?? null,
      iamFleetRole: config?.IamFleetRole ?? null,
      validFrom: toIsoTime(config?.ValidFrom),
      validUntil: toIsoTime(config?.ValidUntil),
      terminateOnExpiry: config?.TerminateInstancesWithExpiration ?? false,
      maxTotalPrice: config?.SpotMaxTotalPrice ?? null,
      excessCapacityTermination: config?.ExcessCapacityTerminationPolicy ?? null,
      launchTemplates: templates.map(({ LaunchTemplateSpecification: template }) => ({
        launchTemplateId: template?.LaunchTemplateId ?? '',
        version: template?.Version ?? null,
      })),
      imageIds: unique(specifications.map((pool) => pool.ImageId)),
      subnetIds: unique([...specifications, ...overrides].map((pool) => pool.SubnetId)),
    },
    instance: null,
  };
}

export function toInstanceRequest(request: SpotInstanceRequest): SpotRequest {
  const launch = request.LaunchSpecification;
  return {
    requestId: request.SpotInstanceRequestId ?? '',
    name: nameFromTags(request.Tags),
    state: request.State ?? null,
    statusCode: request.Status?.Code ?? null,
    statusMessage: request.Status?.Message ?? null,
    instanceTypes: unique([launch?.InstanceType]),
    persistence: request.Type ?? null,
    interruptionBehavior: request.InstanceInterruptionBehavior ?? null,
    createdTime: toIsoTime(request.CreateTime),
    tags: toTags(request.Tags),
    fleet: null,
    instance: {
      instanceId: request.InstanceId ?? null,
      maxPrice: request.SpotPrice ?? null,
      imageId: launch?.ImageId ?? null,
      availabilityZone: request.LaunchedAvailabilityZone ?? null,
      platform: request.ProductDescription ?? null,
      validUntil: toIsoTime(request.ValidUntil),
    },
  };
}

function toFleetEvent(record: HistoryRecord): SpotFleetEvent {
  return {
    timestamp: toIsoTime(record.Timestamp),
    eventType: record.EventType ?? null,
    eventSubType: record.EventInformation?.EventSubType ?? null,
    description: record.EventInformation?.EventDescription ?? null,
    instanceId: record.EventInformation?.InstanceId ?? null,
  };
}

function isFleetId(requestId: string): boolean {
  return requestId.startsWith(FLEET_ID_PREFIX);
}

export function createSpotRequestsService(getClient: () => EC2Client) {
  /** All fleets, or only those with the IDs; EC2 answers an error for a missing ID. */
  async function listFleets(ids?: string[]): Promise<SpotRequest[]> {
    const fleets: SpotRequest[] = [];
    const input = { SpotFleetRequestIds: ids };
    for await (const page of paginateDescribeSpotFleetRequests({ client: getClient() }, input)) {
      fleets.push(...(page.SpotFleetRequestConfigs ?? []).map(toFleetRequest));
    }
    return fleets;
  }

  async function listInstanceRequests(ids?: string[]): Promise<SpotRequest[]> {
    const requests: SpotRequest[] = [];
    const input = { SpotInstanceRequestIds: ids };
    for await (const page of paginateDescribeSpotInstanceRequests({ client: getClient() }, input)) {
      requests.push(...(page.SpotInstanceRequests ?? []).map(toInstanceRequest));
    }
    return requests;
  }

  async function listFleetInstances(fleetId: string): Promise<SpotFleetInstance[]> {
    const instances: SpotFleetInstance[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new DescribeSpotFleetInstancesCommand({
          SpotFleetRequestId: fleetId,
          NextToken: nextToken,
        }),
      );
      for (const instance of page.ActiveInstances ?? []) {
        instances.push({
          instanceId: instance.InstanceId ?? '',
          instanceType: instance.InstanceType ?? null,
          spotRequestId: instance.SpotInstanceRequestId ?? null,
          health: instance.InstanceHealth ?? null,
        });
      }
      nextToken = page.NextToken;
    } while (nextToken);
    return instances;
  }

  async function cancelFleet(id: string, terminateInstances: boolean): Promise<void> {
    const response = await getClient().send(
      new CancelSpotFleetRequestsCommand({
        SpotFleetRequestIds: [id],
        TerminateInstances: terminateInstances,
      }),
    );
    // EC2 answers 200 and lists the fleet when it could not cancel it
    const failure = response.UnsuccessfulFleetRequests?.[0]?.Error;
    if (failure) {
      throw ec2Error(
        failure.Code ?? 'InvalidRequest',
        failure.Message ?? 'The Spot Fleet request could not be cancelled.',
        HTTP_BAD_REQUEST,
      );
    }
  }

  /** One at a time: a fleet that EC2 refuses must not undo what was prepared for a cancelled one. */
  async function cancelFleets(ids: string[], terminateInstances: boolean): Promise<void> {
    for (const id of ids) {
      const ending = terminateInstances ? await listFleetInstances(id) : [];
      await withSharedVolumesKept(
        getClient(),
        ending.map((instance) => instance.instanceId),
        () => cancelFleet(id, terminateInstances),
      );
    }
  }

  async function cancelInstanceRequests(ids: string[], terminateInstances: boolean) {
    // Read first: only the request knows the instance, and terminating is a call of its own
    const requests = terminateInstances ? await listInstanceRequests(ids) : [];
    await getClient().send(new CancelSpotInstanceRequestsCommand({ SpotInstanceRequestIds: ids }));
    const instanceIds = requests.flatMap(({ instance }) => instance?.instanceId ?? []);
    if (instanceIds.length === 0) return;
    await afterFinalStep(
      `The Spot requests were cancelled, but not all of their instances were terminated: ${instanceIds.join(', ')}.`,
      () =>
        withSharedVolumesKept(getClient(), instanceIds, () =>
          getClient().send(new TerminateInstancesCommand({ InstanceIds: instanceIds })),
        ),
    );
  }

  return {
    async listRequests(): Promise<SpotRequest[]> {
      const [fleets, instances] = await Promise.all([listFleets(), listInstanceRequests()]);
      return [...fleets, ...instances];
    },

    async getRequest(requestId: string): Promise<SpotRequest> {
      const requests = await (isFleetId(requestId)
        ? listFleets([requestId])
        : listInstanceRequests([requestId]));
      const request = requests[0];
      if (!request) {
        throw ec2Error(
          'InvalidSpotInstanceRequestID.NotFound',
          `The Spot request ${requestId} does not exist.`,
          HTTP_BAD_REQUEST,
        );
      }
      return request;
    },

    listFleetInstances,

    /** Newest first, as the console shows it. */
    async listFleetHistory(fleetId: string): Promise<SpotFleetEvent[]> {
      const events: SpotFleetEvent[] = [];
      let nextToken: string | undefined;
      do {
        const page = await getClient().send(
          new DescribeSpotFleetRequestHistoryCommand({
            SpotFleetRequestId: fleetId,
            StartTime: HISTORY_START,
            NextToken: nextToken,
          }),
        );
        events.push(...(page.HistoryRecords ?? []).map(toFleetEvent));
        nextToken = page.NextToken;
      } while (nextToken);
      return events.reverse();
    },

    /** EC2 keeps a setting that the request leaves out. */
    async modifyFleet(
      fleetId: string,
      { targetCapacity, terminateExcess }: SpotFleetChange,
    ): Promise<void> {
      await getClient().send(
        new ModifySpotFleetRequestCommand({
          SpotFleetRequestId: fleetId,
          TargetCapacity: targetCapacity,
          ExcessCapacityTerminationPolicy:
            terminateExcess === undefined
              ? undefined
              : terminateExcess
                ? 'default'
                : 'noTermination',
        }),
      );
    },

    async cancelRequests({ requestIds, terminateInstances }: CancelSpotRequestsInput) {
      const fleetIds = requestIds.filter(isFleetId);
      const instanceRequestIds = requestIds.filter((id) => !isFleetId(id));
      if (fleetIds.length > 0) await cancelFleets(fleetIds, terminateInstances);
      if (instanceRequestIds.length > 0) {
        await cancelInstanceRequests(instanceRequestIds, terminateInstances);
      }
    },
  };
}
