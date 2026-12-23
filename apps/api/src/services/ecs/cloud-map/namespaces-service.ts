import { ListServicesByNamespaceCommand } from '@aws-sdk/client-ecs';
import {
  CreateHttpNamespaceCommand,
  DeleteNamespaceCommand,
  GetOperationCommand,
  ListNamespacesCommand,
  type NamespaceSummary as SdkNamespaceSummary,
} from '@aws-sdk/client-servicediscovery';
import { setTimeout as delay } from 'node:timers/promises';
import { arnName, invalidParameter } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import type { OnFailure } from '../with-rollback.js';

/** Cloud Map makes a namespace in the background, on the emulator within a second. */
const OPERATION_POLL_INTERVAL_MS = 200;
const OPERATION_MAX_POLLS = 50;
const ARN_PREFIX = 'arn:';

export interface NamespaceSummary {
  id: string;
  arn: string;
  name: string;
  /** HTTP (API calls only), DNS_PRIVATE or DNS_PUBLIC. */
  type: string;
}

export interface NamespaceMember {
  serviceName: string;
  clusterName: string;
}

function toNamespaceSummary(namespace: SdkNamespaceSummary): NamespaceSummary {
  return {
    id: namespace.Id ?? '',
    arn: namespace.Arn ?? '',
    name: namespace.Name ?? '',
    type: namespace.Type ?? '',
  };
}

export async function listNamespaces(context: EcsContext): Promise<NamespaceSummary[]> {
  const namespaces: SdkNamespaceSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .cloudMap()
      .send(new ListNamespacesCommand({ NextToken: nextToken }));
    namespaces.push(...(response.Namespaces ?? []));
    nextToken = response.NextToken;
  } while (nextToken);
  return namespaces.map(toNamespaceSummary);
}

/** Waits for a create of Cloud Map and answers the ID of the namespace it made. */
export async function waitForNamespace(
  context: EcsContext,
  operationId: string | undefined,
): Promise<string> {
  for (let poll = 0; poll < OPERATION_MAX_POLLS; poll += 1) {
    const { Operation: operation } = await context
      .cloudMap()
      .send(new GetOperationCommand({ OperationId: operationId }));
    if (operation?.Status === 'SUCCESS') return operation.Targets?.NAMESPACE ?? '';
    if (operation?.Status === 'FAIL') {
      throw invalidParameter(operation.ErrorMessage ?? 'The namespace could not be created.');
    }
    await delay(OPERATION_POLL_INTERVAL_MS);
  }
  throw new Error('Cloud Map did not create the namespace in time.');
}

export async function deleteNamespace(context: EcsContext, id: string): Promise<void> {
  await context.cloudMap().send(new DeleteNamespaceCommand({ Id: id }));
}

/**
 * Makes sure the namespace a cluster or a service names exists. A name nobody has yet becomes an
 * HTTP namespace, as ECS does for a cluster's default namespace; the emulator only stores the name.
 */
export async function ensureNamespace(
  context: EcsContext,
  reference: string,
  onFailure: OnFailure,
): Promise<void> {
  const namespaces = await listNamespaces(context);
  if (namespaces.some(({ name, arn }) => name === reference || arn === reference)) return;
  if (reference.startsWith(ARN_PREFIX)) {
    throw invalidParameter(`The namespace ${reference} does not exist.`);
  }
  const { OperationId } = await context
    .cloudMap()
    .send(new CreateHttpNamespaceCommand({ Name: reference }));
  const id = await waitForNamespace(context, OperationId);
  onFailure(() => deleteNamespace(context, id));
}

/** The services of every cluster that use the namespace for Service Connect. */
export async function listNamespaceMembers(
  context: EcsContext,
  namespace: string,
): Promise<NamespaceMember[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .ecs()
      .send(new ListServicesByNamespaceCommand({ namespace, nextToken }));
    arns.push(...(response.serviceArns ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  // arn:aws:ecs:<region>:<account>:service/<cluster>/<service>
  return arns.map((arn) => ({
    serviceName: arnName(arn),
    clusterName: arn.split('/').at(-2) ?? '',
  }));
}
