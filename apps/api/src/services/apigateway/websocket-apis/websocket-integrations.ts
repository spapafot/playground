import { isDeepStrictEqual } from 'node:util';
import {
  CreateIntegrationCommand,
  type CreateIntegrationCommandInput,
  CreateIntegrationResponseCommand,
  DeleteIntegrationCommand,
  DeleteIntegrationResponseCommand,
  GetIntegrationCommand,
  GetIntegrationResponsesCommand,
  type Integration,
  type IntegrationResponse,
  type Route,
  UpdateIntegrationCommand,
  type UpdateIntegrationCommandInput,
  UpdateIntegrationResponseCommand,
} from '@aws-sdk/client-apigatewayv2';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withRollback } from '../../shared/with-rollback.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  functionArnFromIntegrationUri,
  toLambdaIntegrationUri,
} from '../rest-apis/rest-api-mappers.js';
import {
  integrationIdOf,
  LAMBDA_TEMPLATE_KEY,
  MOCK_TEMPLATE_KEY,
  toWebSocketIntegration,
  type WebSocketIntegration,
  type WebSocketIntegrationInput,
} from './websocket-mappers.js';

// Mock and non-proxy Lambda integrations pick their templates by this key, so every message
// uses $default
const DEFAULT_TEMPLATE_SELECTION = '\\$default';
const MOCK_REQUEST_TEMPLATE = '{"statusCode": 200}';

export type OnFailure = (undo: () => Promise<unknown>) => void;
type IntegrationChanges = Partial<Omit<UpdateIntegrationCommandInput, 'ApiId' | 'IntegrationId'>>;

/** The route whose integration is saved. */
interface IntegrationOwner {
  route: Partial<Route>;
  /** Whether another route has the same integration. */
  isShared: boolean;
  /** The integration that the dialog was opened with. */
  loaded: WebSocketIntegration | null | undefined;
}

export async function listAll<Item>(
  load: (nextToken: string | undefined) => Promise<{ Items?: Item[]; NextToken?: string }>,
): Promise<Item[]> {
  const items: Item[] = [];
  let nextToken: string | undefined;
  do {
    const page = await load(nextToken);
    items.push(...(page.Items ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return items;
}

/** With text for the $default key, or without that key for an empty text. */
function withDefaultTemplate(
  templates: Record<string, string> | undefined,
  text: string,
): Record<string, string> {
  const others = Object.entries(templates ?? {}).filter(([key]) => key !== LAMBDA_TEMPLATE_KEY);
  return Object.fromEntries(text.trim() === '' ? others : [...others, [LAMBDA_TEMPLATE_KEY, text]]);
}

/** The fields of an integration that the input changes; everything else in it stays. */
function integrationChanges(
  current: Integration,
  input: WebSocketIntegrationInput,
): IntegrationChanges {
  if (input.type === 'mock') return {};
  let desired: IntegrationChanges;
  if (input.type === 'http') {
    desired = { IntegrationMethod: input.method, IntegrationUri: input.url };
  } else {
    const { templates, functionArn } = input;
    desired = {
      IntegrationType: templates ? 'AWS' : 'AWS_PROXY',
      IntegrationUri:
        functionArnFromIntegrationUri(current.IntegrationUri) === functionArn
          ? current.IntegrationUri
          : toLambdaIntegrationUri(functionArn),
      RequestTemplates: withDefaultTemplate(current.RequestTemplates, templates?.request ?? ''),
      ...(templates && {
        TemplateSelectionExpression:
          current.TemplateSelectionExpression || DEFAULT_TEMPLATE_SELECTION,
      }),
    };
  }
  const before = previousValues(current, desired);
  return Object.fromEntries(
    Object.entries(desired).filter(
      ([field, value]) => !isDeepStrictEqual(before[field as keyof IntegrationChanges], value),
    ),
  );
}

/** What undoes the changes; empty values clear a field that had none. */
function previousValues(current: Integration, changes: IntegrationChanges): IntegrationChanges {
  return {
    ...('IntegrationType' in changes && { IntegrationType: current.IntegrationType }),
    ...('IntegrationMethod' in changes && { IntegrationMethod: current.IntegrationMethod }),
    ...('IntegrationUri' in changes && { IntegrationUri: current.IntegrationUri }),
    ...('RequestTemplates' in changes && { RequestTemplates: current.RequestTemplates ?? {} }),
    ...('TemplateSelectionExpression' in changes && {
      TemplateSelectionExpression: current.TemplateSelectionExpression ?? '',
    }),
  };
}

/** What a new integration of the input's type is made of. */
function newIntegrationFields(
  input: WebSocketIntegrationInput,
): Omit<CreateIntegrationCommandInput, 'ApiId'> {
  if (input.type === 'http') {
    return {
      IntegrationType: 'HTTP_PROXY',
      IntegrationMethod: input.method,
      IntegrationUri: input.url,
    };
  }
  if (input.type === 'mock') {
    return {
      IntegrationType: 'MOCK',
      RequestTemplates: { [MOCK_TEMPLATE_KEY]: MOCK_REQUEST_TEMPLATE },
      TemplateSelectionExpression: DEFAULT_TEMPLATE_SELECTION,
    };
  }
  const { templates } = input;
  return {
    IntegrationType: templates ? 'AWS' : 'AWS_PROXY',
    IntegrationMethod: 'POST',
    IntegrationUri: toLambdaIntegrationUri(input.functionArn),
    RequestTemplates: templates ? { [LAMBDA_TEMPLATE_KEY]: templates.request } : undefined,
    TemplateSelectionExpression: templates ? DEFAULT_TEMPLATE_SELECTION : undefined,
  };
}

function defaultResponseOf(responses: IntegrationResponse[]): IntegrationResponse | undefined {
  return responses.find((item) => item.IntegrationResponseKey === MOCK_TEMPLATE_KEY);
}

/** The integrations of WebSocket routes, with their integration responses. */
export function createWebSocketIntegrations(context: ApigatewayContext) {
  const client = context.http;

  async function listIntegrationResponses(
    apiId: string,
    integration: Integration,
  ): Promise<IntegrationResponse[]> {
    if (integration.IntegrationType !== 'MOCK' && integration.IntegrationType !== 'AWS') return [];
    return listAll((NextToken) =>
      client().send(
        new GetIntegrationResponsesCommand({
          ApiId: apiId,
          IntegrationId: integration.IntegrationId,
          NextToken,
        }),
      ),
    );
  }

  /** With the $default response template of a mock or a non-proxy Lambda integration. */
  async function describeIntegration(
    apiId: string,
    integration: Integration,
  ): Promise<WebSocketIntegration> {
    const response = defaultResponseOf(await listIntegrationResponses(apiId, integration));
    return toWebSocketIntegration(
      integration,
      response?.ResponseTemplates?.[MOCK_TEMPLATE_KEY] ?? null,
    );
  }

  /**
   * The $default integration response: the answer of a mock, or how a non-proxy Lambda answer goes
   * back. Without one, a non-proxy integration returns nothing to the route.
   */
  async function createDefaultResponse(
    apiId: string,
    integrationId: string,
    template: string,
  ): Promise<string> {
    const hasTemplate = template.trim() !== '';
    const created = await client().send(
      new CreateIntegrationResponseCommand({
        ApiId: apiId,
        IntegrationId: integrationId,
        IntegrationResponseKey: MOCK_TEMPLATE_KEY,
        ResponseTemplates: hasTemplate ? { [MOCK_TEMPLATE_KEY]: template } : undefined,
        TemplateSelectionExpression: hasTemplate ? DEFAULT_TEMPLATE_SELECTION : undefined,
      }),
    );
    return created.IntegrationResponseId ?? '';
  }

  /** A failed step deletes the integration again. */
  async function createIntegration(
    apiId: string,
    input: WebSocketIntegrationInput,
  ): Promise<string> {
    return withRollback(async (onFailure) => {
      const created = await client().send(
        new CreateIntegrationCommand({ ApiId: apiId, ...newIntegrationFields(input) }),
      );
      const integrationId = created.IntegrationId ?? '';
      onFailure(() => deleteIntegration(apiId, integrationId));
      if (input.type === 'mock') {
        await createDefaultResponse(apiId, integrationId, input.responseBody);
      }
      if (input.type === 'lambda') {
        if (input.templates) {
          await createDefaultResponse(apiId, integrationId, input.templates.response);
        }
        if (input.grantPermission) {
          await grantApiInvokePermission(context.lambda(), input.functionArn, apiId);
        }
      }
      return integrationId;
    });
  }

  async function deleteIntegration(apiId: string, integrationId: string): Promise<void> {
    await client().send(
      new DeleteIntegrationCommand({ ApiId: apiId, IntegrationId: integrationId }),
    );
  }

  /**
   * For a route whose integration also serves another route, which has to stay as it is. The SDK
   * leaves out the fields that only API Gateway sets.
   */
  async function copyIntegration(apiId: string, integration: Integration): Promise<string> {
    return withRollback(async (onFailure) => {
      const created = await client().send(
        new CreateIntegrationCommand({
          ...integration,
          ApiId: apiId,
          IntegrationType: integration.IntegrationType,
        }),
      );
      const integrationId = created.IntegrationId ?? '';
      onFailure(() => deleteIntegration(apiId, integrationId));
      for (const response of await listIntegrationResponses(apiId, integration)) {
        await client().send(
          new CreateIntegrationResponseCommand({
            ...response,
            ApiId: apiId,
            IntegrationId: integrationId,
          }),
        );
      }
      return integrationId;
    });
  }

  /** Only the $default template of the $default integration response changes. */
  async function saveResponseTemplate(
    apiId: string,
    integration: Integration,
    template: string,
    onFailure: OnFailure,
  ): Promise<void> {
    const ids = { ApiId: apiId, IntegrationId: integration.IntegrationId };
    const response = defaultResponseOf(await listIntegrationResponses(apiId, integration));
    if (!response) {
      const responseId = await createDefaultResponse(apiId, ids.IntegrationId ?? '', template);
      onFailure(() =>
        client().send(
          new DeleteIntegrationResponseCommand({ ...ids, IntegrationResponseId: responseId }),
        ),
      );
      return;
    }
    const responseTemplates = withDefaultTemplate(response.ResponseTemplates, template);
    if (isDeepStrictEqual(responseTemplates, response.ResponseTemplates ?? {})) return;
    const responseIds = { ...ids, IntegrationResponseId: response.IntegrationResponseId };
    await client().send(
      new UpdateIntegrationResponseCommand({
        ...responseIds,
        ResponseTemplates: responseTemplates,
        TemplateSelectionExpression:
          response.TemplateSelectionExpression || DEFAULT_TEMPLATE_SELECTION,
      }),
    );
    onFailure(() =>
      client().send(
        new UpdateIntegrationResponseCommand({
          ...responseIds,
          ResponseTemplates: response.ResponseTemplates ?? {},
          TemplateSelectionExpression: response.TemplateSelectionExpression ?? '',
        }),
      ),
    );
  }

  /** Changes only the fields that differ from the input, so the rest of the integration stays. */
  async function updateIntegration(
    apiId: string,
    current: Integration,
    input: WebSocketIntegrationInput,
    onFailure: OnFailure,
  ): Promise<void> {
    const ids = { ApiId: apiId, IntegrationId: current.IntegrationId };
    const changes = integrationChanges(current, input);
    if (Object.keys(changes).length > 0) {
      await client().send(new UpdateIntegrationCommand({ ...ids, ...changes }));
      onFailure(() =>
        client().send(
          new UpdateIntegrationCommand({ ...ids, ...previousValues(current, changes) }),
        ),
      );
    }
    if (input.type === 'mock') {
      await saveResponseTemplate(apiId, current, input.responseBody, onFailure);
    }
    if (input.type === 'lambda' && input.templates) {
      const updated = { ...current, IntegrationType: 'AWS' as const };
      await saveResponseTemplate(apiId, updated, input.templates.response, onFailure);
    }
  }

  /**
   * Saves the integration of a route and answers its ID. One of the same type is changed in place,
   * which keeps the settings Playground does not show, such as its role, VPC link or timeout.
   * Another type gets a new integration, because those settings do not fit it.
   */
  async function saveIntegration(
    apiId: string,
    { route, isShared, loaded }: IntegrationOwner,
    input: WebSocketIntegrationInput,
    onFailure: OnFailure,
  ): Promise<{ integrationId: string; replacedId: string | null }> {
    const currentId = integrationIdOf(route);
    const current = currentId
      ? await client().send(new GetIntegrationCommand({ ApiId: apiId, IntegrationId: currentId }))
      : null;
    const described = current && (await describeIntegration(apiId, current));
    assertLoadedState(`The integration of route ${route.RouteKey}`, loaded, described);

    if (!current || described?.type !== input.type) {
      const integrationId = await createIntegration(apiId, input);
      onFailure(() => deleteIntegration(apiId, integrationId));
      return { integrationId, replacedId: isShared ? null : currentId };
    }
    if (input.type === 'lambda' && input.grantPermission) {
      await grantApiInvokePermission(context.lambda(), input.functionArn, apiId);
    }
    let integrationId = current.IntegrationId ?? '';
    if (isShared) {
      integrationId = await copyIntegration(apiId, current);
      onFailure(() => deleteIntegration(apiId, integrationId));
    }
    await updateIntegration(apiId, { ...current, IntegrationId: integrationId }, input, onFailure);
    return { integrationId, replacedId: null };
  }

  return { createIntegration, describeIntegration, deleteIntegration, saveIntegration };
}
