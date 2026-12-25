import { request } from '../../../api/client';
import { httpApiApiPath } from '../apigateway-api';
import type { HttpStage } from '../apigateway-types';

export interface AccessLogInput {
  destinationArn: string;
  format: string;
}

export interface SaveAccessLogInput extends AccessLogInput {
  /** What the dialog was opened with, null for access logging that was off. */
  loaded: AccessLogInput | null;
}

function accessLogPath(apiId: string, stageName: string): string {
  return `${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/access-log`;
}

export const httpLoggingApi = {
  update: async (apiId: string, stageName: string, input: SaveAccessLogInput): Promise<HttpStage> =>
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
