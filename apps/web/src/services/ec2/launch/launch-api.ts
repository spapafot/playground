import { request } from '../../../api/client';
import type { LaunchTemplateData } from '../launch-templates/launch-templates-types';
import type { LaunchInput, LaunchPreview, LaunchResult } from './launch-types';

const LAUNCH_API_PATH = '/ec2/launch';

export const launchApi = {
  /** What "Launch more like this" copies from an instance. */
  getInstanceData: async (instanceId: string): Promise<LaunchTemplateData> =>
    (
      await request<{ data: LaunchTemplateData }>(
        `${LAUNCH_API_PATH}/instance-data/${encodeURIComponent(instanceId)}`,
      )
    ).data,

  launchInstances: async (input: LaunchInput): Promise<LaunchResult> =>
    (await request<{ launch: LaunchResult }>(LAUNCH_API_PATH, { method: 'POST', body: input }))
      .launch,

  previewLaunch: async (input: LaunchInput): Promise<LaunchPreview> =>
    (
      await request<{ preview: LaunchPreview }>(`${LAUNCH_API_PATH}/preview`, {
        method: 'POST',
        body: input,
      })
    ).preview,
};
