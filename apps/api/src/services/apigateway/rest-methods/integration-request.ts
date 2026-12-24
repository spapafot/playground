import type {
  Integration,
  PatchOperation,
  PutIntegrationCommandInput,
} from '@aws-sdk/client-api-gateway';
import {
  isProxyIntegration,
  type MethodIntegrationInput,
  type RestIntegrationSummary,
  toPutIntegrationInput,
  toRestIntegrationSummary,
} from '../rest-apis/rest-api-mappers.js';
import {
  type ContentHandling,
  contentHandlingPatches,
  type MapChanges,
  mapPatches,
  replaceWhenChanged,
  withMapChanges,
} from './method-patches.js';

/** What API Gateway calls. These fields belong together, so a save from old ones is refused. */
export type IntegrationBackend = Pick<
  RestIntegrationSummary,
  'kind' | 'proxy' | 'httpMethod' | 'uri' | 'connectionId' | 'credentials'
>;

/** Only what changes in the integration request. */
export interface IntegrationRequestInput {
  integration?: MethodIntegrationInput;
  /** The backend that the form was opened with, null for a method without an integration. */
  loaded?: IntegrationBackend | null;
  timeoutInMillis?: number;
  passthroughBehavior?: 'WHEN_NO_MATCH' | 'WHEN_NO_TEMPLATES' | 'NEVER';
  contentHandling?: ContentHandling | null;
  requestParameters?: MapChanges<string>;
  requestTemplates?: MapChanges<string>;
}

type IntegrationFields = Omit<
  PutIntegrationCommandInput,
  'restApiId' | 'resourceId' | 'httpMethod'
>;

export function integrationBackendOf(integration: Integration): IntegrationBackend {
  const { kind, proxy, httpMethod, uri, connectionId, credentials } =
    toRestIntegrationSummary(integration);
  return { kind, proxy, httpMethod, uri, connectionId, credentials };
}

/** Everything that PutIntegration takes, to put a stored integration again. */
export function storedIntegrationFields(integration: Integration): IntegrationFields {
  return {
    type: integration.type,
    integrationHttpMethod: integration.httpMethod,
    uri: integration.uri,
    connectionType: integration.connectionType,
    connectionId: integration.connectionId,
    integrationTarget: integration.integrationTarget,
    credentials: integration.credentials,
    requestParameters: integration.requestParameters,
    requestTemplates: integration.requestTemplates,
    passthroughBehavior: integration.passthroughBehavior,
    contentHandling: integration.contentHandling,
    timeoutInMillis: integration.timeoutInMillis,
    cacheNamespace: integration.cacheNamespace,
    cacheKeyParameters: integration.cacheKeyParameters,
    tlsConfig: integration.tlsConfig,
    responseTransferMode: integration.responseTransferMode,
  };
}

/** UpdateIntegration cannot change the type, so another one needs PutIntegration. */
export function needsPutIntegration(
  current: Integration | undefined,
  wanted: MethodIntegrationInput | undefined,
): boolean {
  if (!current) return true;
  if (!wanted) return false;
  const { kind, proxy } = toRestIntegrationSummary(current);
  return kind !== wanted.type || proxy !== isProxyIntegration(wanted);
}

/** A stored URI can hold more than the function, such as a stage variable, so it is not built anew. */
function keepsFunction(current: Integration, wanted: MethodIntegrationInput | undefined): boolean {
  return (
    wanted?.type === 'lambda' &&
    toRestIntegrationSummary(current).functionArn === wanted.functionArn
  );
}

/** The UpdateIntegration operations that save the form; they keep the integration responses. */
export function integrationRequestPatches(
  current: Integration,
  input: IntegrationRequestInput,
  httpMethod: string,
  region: string,
): PatchOperation[] {
  const { integration } = input;
  const backend: Partial<IntegrationFields> = integration
    ? toPutIntegrationInput(integration, httpMethod, region)
    : {};
  return [
    ...(keepsFunction(current, integration)
      ? []
      : replaceWhenChanged('/uri', current.uri ?? '', backend.uri)),
    ...replaceWhenChanged('/httpMethod', current.httpMethod ?? '', backend.integrationHttpMethod),
    ...replaceWhenChanged('/connectionId', current.connectionId ?? '', backend.connectionId),
    ...replaceWhenChanged('/credentials', current.credentials ?? '', backend.credentials),
    ...replaceWhenChanged(
      '/timeoutInMillis',
      String(current.timeoutInMillis ?? ''),
      input.timeoutInMillis?.toString(),
    ),
    ...replaceWhenChanged(
      '/passthroughBehavior',
      current.passthroughBehavior ?? '',
      input.passthroughBehavior,
    ),
    ...contentHandlingPatches(current.contentHandling, input.contentHandling),
    ...mapPatches('/requestParameters', current.requestParameters, input.requestParameters),
    ...mapPatches('/requestTemplates', current.requestTemplates, input.requestTemplates),
  ];
}

/**
 * PutIntegration starts from nothing, so the stored settings that still fit go along: the role and
 * the TLS and VPC link settings belong to one kind of backend, and only a proxy can stream.
 */
export function newIntegrationFields(
  current: Integration,
  integration: MethodIntegrationInput,
  input: IntegrationRequestInput,
  httpMethod: string,
  region: string,
): IntegrationFields {
  const stored = storedIntegrationFields(current);
  const isSameKind = toRestIntegrationSummary(current).kind === integration.type;
  const contentHandling =
    input.contentHandling === undefined ? stored.contentHandling : input.contentHandling;
  return {
    timeoutInMillis: input.timeoutInMillis ?? stored.timeoutInMillis,
    passthroughBehavior: input.passthroughBehavior ?? stored.passthroughBehavior,
    contentHandling: contentHandling ?? undefined,
    cacheNamespace: stored.cacheNamespace,
    cacheKeyParameters: stored.cacheKeyParameters,
    ...(isSameKind && {
      credentials: stored.credentials,
      tlsConfig: stored.tlsConfig,
      integrationTarget: stored.integrationTarget,
    }),
    ...(isProxyIntegration(integration) && { responseTransferMode: stored.responseTransferMode }),
    ...toPutIntegrationInput(integration, httpMethod, region),
    ...(keepsFunction(current, integration) && { uri: stored.uri }),
    requestParameters: withMapChanges(stored.requestParameters, input.requestParameters),
    requestTemplates: withMapChanges(stored.requestTemplates, input.requestTemplates),
  };
}
