import { request } from '../../../api/client';
import type { CreatedResource } from '../sns-types';
import type {
  CreatePlatformApplicationInput,
  EndpointInput,
  PlatformApplication,
  PlatformEndpoint,
  UpdateEndpointInput,
  UpdatePlatformApplicationInput,
} from './mobile-push-types';

const APPLICATIONS_PATH = '/sns/platform-applications';

export function applicationApiPath(applicationArn: string): string {
  return `${APPLICATIONS_PATH}/${encodeURIComponent(applicationArn)}`;
}

export function endpointApiPath(endpointArn: string): string {
  return `/sns/platform-endpoints/${encodeURIComponent(endpointArn)}`;
}

export const mobilePushApi = {
  listApplications: async (): Promise<PlatformApplication[]> =>
    (await request<{ platformApplications: PlatformApplication[] }>(APPLICATIONS_PATH))
      .platformApplications,

  getApplication: async (applicationArn: string): Promise<PlatformApplication> =>
    (
      await request<{ platformApplication: PlatformApplication }>(
        applicationApiPath(applicationArn),
      )
    ).platformApplication,

  createApplication: (input: CreatePlatformApplicationInput): Promise<CreatedResource> =>
    request<CreatedResource>(APPLICATIONS_PATH, { method: 'POST', body: input }),

  updateApplication: (
    applicationArn: string,
    input: UpdatePlatformApplicationInput,
  ): Promise<void> =>
    request<void>(applicationApiPath(applicationArn), { method: 'PATCH', body: input }),

  deleteApplication: (applicationArn: string): Promise<void> =>
    request<void>(applicationApiPath(applicationArn), { method: 'DELETE' }),

  listEndpoints: async (applicationArn: string): Promise<PlatformEndpoint[]> =>
    (
      await request<{ endpoints: PlatformEndpoint[] }>(
        `${applicationApiPath(applicationArn)}/endpoints`,
      )
    ).endpoints,

  createEndpoint: (applicationArn: string, input: EndpointInput): Promise<CreatedResource> =>
    request<CreatedResource>(`${applicationApiPath(applicationArn)}/endpoints`, {
      method: 'POST',
      body: input,
    }),

  updateEndpoint: (endpointArn: string, input: UpdateEndpointInput): Promise<void> =>
    request<void>(endpointApiPath(endpointArn), { method: 'PATCH', body: input }),

  deleteEndpoint: (endpointArn: string): Promise<void> =>
    request<void>(endpointApiPath(endpointArn), { method: 'DELETE' }),
};
