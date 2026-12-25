import {
  type ApiDestination,
  CreateApiDestinationCommand,
  DeleteApiDestinationCommand,
  DescribeApiDestinationCommand,
  ListApiDestinationsCommand,
  UpdateApiDestinationCommand,
} from '@aws-sdk/client-eventbridge';
import { assertNotChangedByBoth } from '../../shared/merge-edit.js';
import { describeNamed, emptyToNull, PAGE_SIZE } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';

export const API_DESTINATION_HTTP_METHODS = [
  'POST',
  'GET',
  'HEAD',
  'OPTIONS',
  'PUT',
  'PATCH',
  'DELETE',
] as const;

const CONNECTION_RESOURCE = ':connection/';
/** The request that events go out with: the credentials of the connection are for its endpoint. */
const REQUEST_FIELDS = ['connectionArn', 'endpoint', 'httpMethod'] as const;

export interface ApiDestinationSummary {
  name: string;
  arn: string;
  /** ACTIVE or INACTIVE. */
  state: string;
  connectionArn: string;
  connectionName: string;
  /** May end in a "*" that each target fills in with a path parameter. */
  endpoint: string;
  httpMethod: string;
  /** EventBridge sets 300 when none is given. */
  rateLimitPerSecond: number | null;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ApiDestinationDetail extends ApiDestinationSummary {
  description: string | null;
}

export interface ApiDestinationInput {
  description?: string;
  connectionArn: string;
  endpoint: string;
  httpMethod: (typeof API_DESTINATION_HTTP_METHODS)[number];
  rateLimitPerSecond?: number;
}

/** The settings that a page was opened with, whatever they are. */
export type LoadedApiDestination = Omit<ApiDestinationInput, 'httpMethod'> & {
  httpMethod: string;
};

export interface CreateApiDestinationInput extends ApiDestinationInput {
  name: string;
}

/** "connection/<name>/<id>" names the connection by its middle part. */
export function connectionNameFromArn(arn: string): string {
  return arn.split(CONNECTION_RESOURCE)[1]?.split('/')[0] ?? '';
}

export function toApiDestinationSummary(destination: ApiDestination): ApiDestinationSummary {
  const connectionArn = destination.ConnectionArn ?? '';
  return {
    name: destination.Name ?? '',
    arn: destination.ApiDestinationArn ?? '',
    state: destination.ApiDestinationState ?? '',
    connectionArn,
    connectionName: connectionNameFromArn(connectionArn),
    endpoint: destination.InvocationEndpoint ?? '',
    httpMethod: destination.HttpMethod ?? '',
    rateLimitPerSecond: destination.InvocationRateLimitPerSecond ?? null,
    createdAt: destination.CreationTime?.toISOString() ?? null,
    modifiedAt: destination.LastModifiedTime?.toISOString() ?? null,
  };
}

export async function listApiDestinations(
  context: EventBridgeContext,
): Promise<ApiDestinationSummary[]> {
  const destinations: ApiDestinationSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .eventbridge()
      .send(new ListApiDestinationsCommand({ Limit: PAGE_SIZE, NextToken: nextToken }));
    destinations.push(...(page.ApiDestinations ?? []).map(toApiDestinationSummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return destinations;
}

export async function getApiDestination(
  context: EventBridgeContext,
  name: string,
): Promise<ApiDestinationDetail> {
  const destination = await describeNamed(`The API destination ${name}`, () =>
    context.eventbridge().send(new DescribeApiDestinationCommand({ Name: name })),
  );
  return {
    ...toApiDestinationSummary(destination),
    description: emptyToNull(destination.Description),
  };
}

export async function createApiDestination(
  context: EventBridgeContext,
  input: CreateApiDestinationInput,
): Promise<string> {
  const response = await context.eventbridge().send(
    new CreateApiDestinationCommand({
      Name: input.name,
      Description: input.description,
      ConnectionArn: input.connectionArn,
      InvocationEndpoint: input.endpoint,
      HttpMethod: input.httpMethod,
      InvocationRateLimitPerSecond: input.rateLimitPerSecond,
    }),
  );
  return response.ApiDestinationArn ?? '';
}

/**
 * Changes only what the user changed since `loaded`. Refused when both sides changed the request
 * that events go out with.
 */
export async function updateApiDestination(
  context: EventBridgeContext,
  name: string,
  edited: ApiDestinationInput,
  loaded?: LoadedApiDestination,
): Promise<string> {
  const current = await getApiDestination(context, name);
  assertNotChangedByBoth<Pick<LoadedApiDestination, (typeof REQUEST_FIELDS)[number]>>(
    `The API destination ${name}`,
    { current, edited, loaded },
    [REQUEST_FIELDS],
  );
  function ifEdited<Field extends keyof ApiDestinationInput>(
    field: Field,
  ): ApiDestinationInput[Field] | undefined {
    return !loaded || edited[field] !== loaded[field] ? edited[field] : undefined;
  }
  const isDescriptionCleared = !edited.description && (!loaded || Boolean(loaded.description));
  // UpdateApiDestination keeps what is left out, so a cleared description is sent empty
  const response = await context.eventbridge().send(
    new UpdateApiDestinationCommand({
      Name: name,
      Description: isDescriptionCleared ? '' : ifEdited('description'),
      ConnectionArn: ifEdited('connectionArn'),
      InvocationEndpoint: ifEdited('endpoint'),
      HttpMethod: ifEdited('httpMethod'),
      InvocationRateLimitPerSecond: ifEdited('rateLimitPerSecond'),
    }),
  );
  return response.ApiDestinationArn ?? '';
}

export async function deleteApiDestination(
  context: EventBridgeContext,
  name: string,
): Promise<void> {
  await context.eventbridge().send(new DeleteApiDestinationCommand({ Name: name }));
}
