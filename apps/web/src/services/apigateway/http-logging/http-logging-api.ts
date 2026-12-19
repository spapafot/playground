import { request } from '../../../api/client';
import { httpApiApiPath } from '../apigateway-api';
import type { HttpStage } from '../apigateway-types';

export interface AccessLogInput {
  destinationArn: string;
  format: string;
}

function accessLogPath(apiId: string, stageName: string): string {
  return `${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/access-log`;
}

export const httpLoggingApi = {
  update: async (apiId: string, stageName: string, input: AccessLogInput): Promise<HttpStage> =>
    (
      await request<{ stage: HttpStage }>(accessLogPath(apiId, stageName), {
        method: 'PUT',
        body: input,
      })
    ).stage,
  remove: async (apiId: string, stageName: string): Promise<HttpStage> =>
    (
      await request<{ stage: HttpStage }>(accessLogPath(apiId, stageName), {
        method: 'DELETE',
      })
    ).stage,
};
