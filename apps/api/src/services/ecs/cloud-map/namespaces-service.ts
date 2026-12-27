import { ListServicesByNamespaceCommand } from '@aws-sdk/client-ecs';
import {
  CreateHttpNamespaceCommand,
  CreatePrivateDnsNamespaceCommand,
  DeleteNamespaceCommand,
  GetOperationCommand,
  ListNamespacesCommand,
  type NamespaceSummary as SdkNamespaceSummary,
} from '@aws-sdk/client-servicediscovery';
import { setTimeout as delay } from 'node:timers/promises';
import type { OnFailure } from '../../shared/with-rollback.js';
import { arnName, invalidParameter } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';

/** Cloud Map makes and deletes a namespace in the background, on the emulator within a second. */
const OPERATION_POLL_INTERVAL_MS = 200;
const OPERATION_MAX_POLLS = 50;
const ARN_PREFIX = 'arn:';
const HTTP_NAMESPACE = 'HTTP';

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

/**
 * The name of a namespace that ECS stores by its ARN, as it does for the default of a cluster and
 * for a service that takes that default. A namespace that is gone keeps its ARN.
 */
export async function namespaceName(context: EcsContext, reference: string): Promise<string> {
  if (!reference.startsWith(ARN_PREFIX)) return reference;
  const namespaces = await listNamespaces(context);
  return namespaces.find(({ arn }) => arn === reference)?.name || reference;
}

/** Waits for an operation of Cloud Map and answers the ID of the namespace it was about. */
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
      throw invalidParameter(
        operation.ErrorMessage ?? 'Cloud Map could not finish the change of the namespace.',
      );
    }
    await delay(OPERATION_POLL_INTERVAL_MS);
  }
  throw new Error('Cloud Map did not finish the change of the namespace in time.');
}

/** Waits until it is gone, because a create tried again at once would still find it by its name. */
export async function deleteNamespace(context: EcsContext, id: string): Promise<void> {
  const { OperationId } = await context.cloudMap().send(new DeleteNamespaceCommand({ Id: id }));
  await waitForNamespace(context, OperationId);
}

/** A namespace that is named by its ARN can't be made. */
function assertName(reference: string): void {
  if (reference.startsWith(ARN_PREFIX)) {
    throw invalidParameter(`The namespace ${reference} does not exist.`);
  }
}

/**
 * Makes sure the namespace a cluster or a service names exists. A name nobody has yet becomes an
 * HTTP namespace, as ECS does for a cluster's default namespace. Playground makes it itself, so it
 * can take it back when the cluster or the service is refused.
 */
export async function ensureNamespace(
  context: EcsContext,
  reference: string,
  onFailure: OnFailure,
): Promise<void> {
  const namespaces = await listNamespaces(context);
  if (namespaces.some(({ name, arn }) => name === reference || arn === reference)) return;
  assertName(reference);
  const { OperationId } = await context
    .cloudMap()
    .send(new CreateHttpNamespaceCommand({ Name: reference }));
  const id = await waitForNamespace(context, OperationId);
  onFailure(() => deleteNamespace(context, id));
}

/**
 * The ID of the DNS namespace that a service registers its tasks in. A name nobody has yet becomes
 * a private DNS namespace of the VPC, as the console makes it.
 */
export async function ensureDnsNamespace(
  context: EcsContext,
  reference: string,
  vpcId: string,
  onFailure: OnFailure,
): Promise<string> {
  const matches = (await listNamespaces(context)).filter(
    ({ name, arn }) => name === reference || arn === reference,
  );
  const dnsNamespace = matches.find(({ type }) => type !== HTTP_NAMESPACE);
  if (dnsNamespace) return dnsNamespace.id;
  if (matches.length > 0) {
    throw invalidParameter(
      `The namespace ${reference} answers API calls only. Service discovery needs a DNS namespace.`,
    );
  }
  assertName(reference);
  const { OperationId } = await context
    .cloudMap()
    .send(new CreatePrivateDnsNamespaceCommand({ Name: reference, Vpc: vpcId }));
  const id = await waitForNamespace(context, OperationId);
  onFailure(() => deleteNamespace(context, id));
  return id;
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
