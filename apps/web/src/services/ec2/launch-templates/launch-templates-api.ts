import { request } from '../../../api/client';
import type {
  CreateLaunchTemplateInput,
  CreateLaunchTemplateVersionInput,
  LaunchTemplateData,
  LaunchTemplateDetail,
  LaunchTemplateSummary,
  LaunchTemplateVersionSummary,
} from './launch-templates-types';

const LAUNCH_TEMPLATES_API_PATH = '/ec2/launch-templates';

function templatePath(launchTemplateId: string, suffix = ''): string {
  return `${LAUNCH_TEMPLATES_API_PATH}/${encodeURIComponent(launchTemplateId)}${suffix}`;
}

/** Launch templates and their versions; tags go through the shared tags API. */
export const launchTemplatesApi = {
  listLaunchTemplates: async (): Promise<LaunchTemplateSummary[]> =>
    (await request<{ launchTemplates: LaunchTemplateSummary[] }>(LAUNCH_TEMPLATES_API_PATH))
      .launchTemplates,

  getLaunchTemplate: async (launchTemplateId: string): Promise<LaunchTemplateDetail> =>
    (await request<{ launchTemplate: LaunchTemplateDetail }>(templatePath(launchTemplateId)))
      .launchTemplate,

  /** The settings of an instance, without what belongs to that instance only. */
  getInstanceData: async (instanceId: string): Promise<LaunchTemplateData> =>
    (
      await request<{ data: LaunchTemplateData }>(
        `${LAUNCH_TEMPLATES_API_PATH}/instance-data/${encodeURIComponent(instanceId)}`,
      )
    ).data,

  createLaunchTemplate: async (input: CreateLaunchTemplateInput): Promise<LaunchTemplateSummary> =>
    (
      await request<{ launchTemplate: LaunchTemplateSummary }>(LAUNCH_TEMPLATES_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).launchTemplate,

  createLaunchTemplateVersion: async (
    launchTemplateId: string,
    input: CreateLaunchTemplateVersionInput,
  ): Promise<LaunchTemplateVersionSummary> =>
    (
      await request<{ launchTemplateVersion: LaunchTemplateVersionSummary }>(
        templatePath(launchTemplateId, '/versions'),
        { method: 'POST', body: input },
      )
    ).launchTemplateVersion,

  setDefaultVersion: (launchTemplateId: string, versionNumber: number): Promise<void> =>
    request<void>(templatePath(launchTemplateId, '/default-version'), {
      method: 'PUT',
      body: { versionNumber },
    }),

  deleteLaunchTemplateVersion: (launchTemplateId: string, versionNumber: number): Promise<void> =>
    request<void>(templatePath(launchTemplateId, `/versions/${versionNumber}`), {
      method: 'DELETE',
    }),

  deleteLaunchTemplate: (launchTemplateId: string): Promise<void> =>
    request<void>(templatePath(launchTemplateId), { method: 'DELETE' }),
};
