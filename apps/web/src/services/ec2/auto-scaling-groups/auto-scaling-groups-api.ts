import { request } from '../../../api/client';
import type {
  AutoScalingGroupSummary,
  CreateAutoScalingGroupInput,
  GroupSizeInput,
  LaunchTemplateOption,
  LaunchTemplateVersionSummary,
  ScalingActivitySummary,
  ScalingPolicySummary,
  TargetGroupOption,
  TargetTrackingPolicyInput,
} from './auto-scaling-groups-types';

const GROUPS_API_PATH = '/ec2/auto-scaling-groups';
const OPTIONS_API_PATH = `${GROUPS_API_PATH}/options`;

function groupPath(name: string): string {
  return `${GROUPS_API_PATH}/${encodeURIComponent(name)}`;
}

export const autoScalingGroupsApi = {
  listGroups: async (): Promise<AutoScalingGroupSummary[]> =>
    (await request<{ autoScalingGroups: AutoScalingGroupSummary[] }>(GROUPS_API_PATH))
      .autoScalingGroups,

  getGroup: async (name: string): Promise<AutoScalingGroupSummary> =>
    (await request<{ autoScalingGroup: AutoScalingGroupSummary }>(groupPath(name)))
      .autoScalingGroup,

  createGroup: async (input: CreateAutoScalingGroupInput): Promise<AutoScalingGroupSummary> =>
    (
      await request<{ autoScalingGroup: AutoScalingGroupSummary }>(GROUPS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).autoScalingGroup,

  updateGroupSize: (name: string, size: GroupSizeInput): Promise<void> =>
    request<void>(groupPath(name), { method: 'PATCH', body: size }),

  deleteGroup: (name: string): Promise<void> =>
    request<void>(groupPath(name), { method: 'DELETE' }),

  listActivities: async (name: string): Promise<ScalingActivitySummary[]> =>
    (await request<{ activities: ScalingActivitySummary[] }>(`${groupPath(name)}/activities`))
      .activities,

  listPolicies: async (name: string): Promise<ScalingPolicySummary[]> =>
    (await request<{ policies: ScalingPolicySummary[] }>(`${groupPath(name)}/policies`)).policies,

  createPolicy: async (
    name: string,
    input: TargetTrackingPolicyInput,
  ): Promise<ScalingPolicySummary> =>
    (
      await request<{ policy: ScalingPolicySummary }>(`${groupPath(name)}/policies`, {
        method: 'POST',
        body: input,
      })
    ).policy,

  listLaunchTemplates: async (): Promise<LaunchTemplateOption[]> =>
    (
      await request<{ launchTemplates: LaunchTemplateOption[] }>(
        `${OPTIONS_API_PATH}/launch-templates`,
      )
    ).launchTemplates,

  listLaunchTemplateVersions: async (
    launchTemplateId: string,
  ): Promise<LaunchTemplateVersionSummary[]> =>
    (
      await request<{ versions: LaunchTemplateVersionSummary[] }>(
        `${OPTIONS_API_PATH}/launch-templates/${encodeURIComponent(launchTemplateId)}/versions`,
      )
    ).versions,

  listTargetGroups: async (): Promise<TargetGroupOption[]> =>
    (await request<{ targetGroups: TargetGroupOption[] }>(`${OPTIONS_API_PATH}/target-groups`))
      .targetGroups,
};
