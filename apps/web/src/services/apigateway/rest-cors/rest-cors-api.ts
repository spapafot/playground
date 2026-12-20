import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { restApiApiPath } from '../apigateway-api';
import { apigatewayKeys } from '../apigateway-queries';

export type CorsGatewayResponse = 'DEFAULT_4XX' | 'DEFAULT_5XX';

export interface EnableCorsInput {
  gatewayResponses: CorsGatewayResponse[];
  /** The resource's methods that answer with CORS headers; OPTIONS is always added. */
  methods: string[];
  allowHeaders: string;
  allowOrigin: string;
  exposeHeaders: string;
  maxAge: number | null;
  allowCredentials: boolean;
}

export interface EnableCorsResult {
  updatedMethods: string[];
  /** Proxy integrations, whose backend has to send the headers itself. */
  proxyMethods: string[];
}

async function enableCors(
  apiId: string,
  resourceId: string,
  input: EnableCorsInput,
): Promise<EnableCorsResult> {
  const path = `${restApiApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}/cors`;
  return (await request<{ cors: EnableCorsResult }>(path, { method: 'POST', body: input })).cors;
}

export function useEnableCors(
  apiId: string,
  resourceId: string,
): UseMutationResult<EnableCorsResult, ApiError, EnableCorsInput> {
  const queryClient = useQueryClient();
  return useMutation<EnableCorsResult, ApiError, EnableCorsInput>({
    mutationFn: (input) => enableCors(apiId, resourceId, input),
    // The OPTIONS method is new, and every method's responses changed
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.restApi(apiId) }),
  });
}
