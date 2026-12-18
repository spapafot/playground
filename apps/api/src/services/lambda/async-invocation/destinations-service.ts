import {
  type EventSourceMappingConfiguration,
  UpdateEventSourceMappingCommand,
  paginateListEventSourceMappings,
} from '@aws-sdk/client-lambda';
import { apiError, mapsToRequestedFunction } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { grantToExecutionRole } from '../role-permissions.js';
import { getAsyncInvocation, setAsyncDestination } from './async-invocation-service.js';

const DESTINATION_POLICY_PURPOSE = 'LambdaDestination';

export type DestinationCondition = 'OnSuccess' | 'OnFailure';

/** Where Lambda sends the record of an invocation; null uuid means asynchronous invocations. */
export interface FunctionDestination {
  condition: DestinationCondition;
  destinationArn: string;
  /** The event source mapping the destination belongs to, or null. */
  eventSourceMappingUuid: string | null;
  eventSourceArn: string | null;
}

export interface DestinationInput {
  condition: DestinationCondition;
  destinationArn: string;
  eventSourceMappingUuid: string | null;
  /** Adds the permissions for the destination to the execution role first. */
  addRequiredPermissions: boolean;
}

export type DestinationKey = Pick<DestinationInput, 'condition' | 'eventSourceMappingUuid'>;

/** The calls Lambda makes for each kind of destination, by the service in its ARN. */
const DESTINATION_ACTIONS = new Map<string, string[]>([
  ['sqs', ['sqs:SendMessage']],
  ['sns', ['sns:Publish']],
  ['lambda', ['lambda:InvokeFunction']],
  ['events', ['events:PutEvents']],
  ['s3', ['s3:PutObject', 's3:ListBucket']],
]);

function grantForDestination(destinationArn: string) {
  const service = destinationArn.split(':')[2] ?? '';
  const actions = DESTINATION_ACTIONS.get(service);
  if (!actions) {
    throw apiError('InvalidDestination', 400, `Lambda has no destinations of the type ${service}.`);
  }
  const resources = service === 's3' ? [destinationArn, `${destinationArn}/*`] : [destinationArn];
  return { purpose: DESTINATION_POLICY_PURPOSE, actions, resources };
}

async function listMappingConfigurations(
  context: LambdaContext,
  functionName: string,
): Promise<EventSourceMappingConfiguration[]> {
  const mappings: EventSourceMappingConfiguration[] = [];
  const pages = paginateListEventSourceMappings(
    { client: context.lambda() },
    { FunctionName: functionName },
  );
  for await (const page of pages) mappings.push(...(page.EventSourceMappings ?? []));
  return mappings.filter(({ FunctionArn }) => mapsToRequestedFunction(FunctionArn, functionName));
}

export async function listDestinations(
  context: LambdaContext,
  functionName: string,
): Promise<FunctionDestination[]> {
  const [asyncInvocation, mappings] = await Promise.all([
    getAsyncInvocation(context, functionName),
    listMappingConfigurations(context, functionName),
  ]);
  const destinations: FunctionDestination[] = [];
  const asyncSource = { eventSourceMappingUuid: null, eventSourceArn: null };
  if (asyncInvocation.onSuccessArn) {
    const destinationArn = asyncInvocation.onSuccessArn;
    destinations.push({ condition: 'OnSuccess', destinationArn, ...asyncSource });
  }
  if (asyncInvocation.onFailureArn) {
    const destinationArn = asyncInvocation.onFailureArn;
    destinations.push({ condition: 'OnFailure', destinationArn, ...asyncSource });
  }
  for (const mapping of mappings) {
    const destinationArn = mapping.DestinationConfig?.OnFailure?.Destination;
    if (!destinationArn) continue;
    destinations.push({
      condition: 'OnFailure',
      destinationArn,
      eventSourceMappingUuid: mapping.UUID ?? null,
      eventSourceArn: mapping.EventSourceArn ?? null,
    });
  }
  return destinations;
}

async function setDestination(
  context: LambdaContext,
  functionName: string,
  key: DestinationKey,
  destinationArn: string | null,
): Promise<void> {
  if (key.eventSourceMappingUuid === null) {
    await setAsyncDestination(context, functionName, key.condition, destinationArn);
    return;
  }
  await context.lambda().send(
    new UpdateEventSourceMappingCommand({
      UUID: key.eventSourceMappingUuid,
      DestinationConfig: { OnFailure: destinationArn ? { Destination: destinationArn } : {} },
    }),
  );
}

/** Adds the destination, replacing one that is already set for the same source and condition. */
export async function putDestination(
  context: LambdaContext,
  functionName: string,
  input: DestinationInput,
): Promise<void> {
  const grant = grantForDestination(input.destinationArn);
  if (input.addRequiredPermissions) await grantToExecutionRole(context, functionName, grant);
  await setDestination(context, functionName, input, input.destinationArn);
}

export async function deleteDestination(
  context: LambdaContext,
  functionName: string,
  key: DestinationKey,
): Promise<void> {
  await setDestination(context, functionName, key, null);
}
