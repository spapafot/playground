import {
  type APIGatewayClient,
  CreateRequestValidatorCommand,
  GetRequestValidatorCommand,
  GetRequestValidatorsCommand,
  type RequestValidator,
} from '@aws-sdk/client-api-gateway';
import type { RestMethodDetail } from './rest-api-mappers.js';

/** The console's request validator choices; it creates the validator a choice needs. */
export const REQUEST_VALIDATOR_KINDS = [
  'NONE',
  'BODY',
  'PARAMETERS',
  'BODY_AND_PARAMETERS',
] as const;
export type RequestValidatorKind = (typeof REQUEST_VALIDATOR_KINDS)[number];

const VALIDATOR_FLAGS: Record<
  Exclude<RequestValidatorKind, 'NONE'>,
  { validateRequestBody: boolean; validateRequestParameters: boolean; name: string }
> = {
  BODY: { validateRequestBody: true, validateRequestParameters: false, name: 'Validate body' },
  PARAMETERS: {
    validateRequestBody: false,
    validateRequestParameters: true,
    name: 'Validate query string parameters and headers',
  },
  BODY_AND_PARAMETERS: {
    validateRequestBody: true,
    validateRequestParameters: true,
    name: 'Validate body, query string parameters, and headers',
  },
};

export function requestValidatorKind(validator: RequestValidator): RequestValidatorKind {
  const body = validator.validateRequestBody ?? false;
  const parameters = validator.validateRequestParameters ?? false;
  if (body && parameters) return 'BODY_AND_PARAMETERS';
  if (body) return 'BODY';
  if (parameters) return 'PARAMETERS';
  return 'NONE';
}

/** Adds what the method's validator checks, which the method itself only names by ID. */
export async function withRequestValidator(
  client: APIGatewayClient,
  restApiId: string,
  method: RestMethodDetail,
): Promise<RestMethodDetail> {
  if (!method.requestValidatorId) return method;
  const validator = await client.send(
    new GetRequestValidatorCommand({ restApiId, requestValidatorId: method.requestValidatorId }),
  );
  return { ...method, requestValidator: requestValidatorKind(validator) };
}

/** The ID of a validator that checks what the choice asks for, created when the API has none. */
export async function ensureRequestValidator(
  client: APIGatewayClient,
  restApiId: string,
  kind: RequestValidatorKind,
): Promise<string | null> {
  if (kind === 'NONE') return null;
  const { items = [] } = await client.send(new GetRequestValidatorsCommand({ restApiId }));
  const existing = items.find((validator) => requestValidatorKind(validator) === kind);
  if (existing?.id) return existing.id;
  const created = await client.send(
    new CreateRequestValidatorCommand({ restApiId, ...VALIDATOR_FLAGS[kind] }),
  );
  return created.id ?? null;
}
