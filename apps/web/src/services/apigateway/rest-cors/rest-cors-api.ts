import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { restApiApiPath } from '../apigateway-api';
import { apigatewayKeys } from '../apigateway-queries';

export type CorsGatewayResponse = 'DEFAULT_4XX' | 'DEFAULT_5XX';

/** What the preflight answer of a resource allows. */
export interface CorsSettings {
  /** The methods that browsers may use, without OPTIONS. */
  methods: string[];
  allowHeaders: string;
  allowOrigin: string;
  exposeHeaders: string;
  maxAge: number | null;
  allowCredentials: boolean;
}

/** `methods` are the resource's methods that answer with CORS headers; OPTIONS is always added. */
export interface EnableCorsInput extends CorsSettings {
  gatewayResponses: CorsGatewayResponse[];
  /** What the form was opened with. The API refuses the save when it changed since. */
  loaded: CorsSettings | null;
}

export interface EnableCorsResult {
  updatedMethods: string[];
  /** Proxy integrations, whose backend has to send the headers itself. */
  proxyMethods: string[];
}

function corsPath(apiId: string, resourceId: string): string {
  return `${restApiApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}/cors`;
}

async function getCors(apiId: string, resourceId: string): Promise<CorsSettings | null> {
  return (await request<{ cors: CorsSettings | null }>(corsPath(apiId, resourceId))).cors;
}

async function enableCors(
  apiId: string,
  resourceId: string,
  input: EnableCorsInput,
): Promise<EnableCorsResult> {
  const path = corsPath(apiId, resourceId);
  return (await request<{ cors: EnableCorsResult }>(path, { method: 'POST', body: input })).cors;
}

export function restCorsKey(apiId: string, resourceId: string) {
  return [...apigatewayKeys.restApi(apiId), 'cors', resourceId] as const;
}

/** Null data for a resource without CORS. */
export function useRestCors(
  apiId: string,
  resourceId: string,
): UseQueryResult<CorsSettings | null, ApiError> {
  return useQuery<CorsSettings | null, ApiError>({
    queryKey: restCorsKey(apiId, resourceId),
    queryFn: () => getCors(apiId, resourceId),
  });
}

export function useEnableCors(
  apiId: string,
  resourceId: string,
): UseMutationResult<EnableCorsResult, ApiError, EnableCorsInput> {
  const queryClient = useQueryClient();
  return useMutation<EnableCorsResult, ApiError, EnableCorsInput>({
    mutationFn: (input) => enableCors(apiId, resourceId, input),
    // The OPTIONS method is new, and every method's responses changed. After a refused save the
    // form needs the stored settings
    onSettled: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.restApi(apiId) }),
  });
}
