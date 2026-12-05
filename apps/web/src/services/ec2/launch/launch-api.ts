import { request } from '../../../api/client';
import type { LaunchInput, LaunchPreview, LaunchResult } from './launch-types';

const LAUNCH_API_PATH = '/ec2/launch';

export const launchApi = {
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
