import { request } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import type { MetricTimeWindow } from '../../../components/metric-time-range';
import type {
  BandwidthWeighting,
  CapacityReservationSettingInput,
  ConsoleOutput,
  CpuCredits,
  HostnameOptionsInput,
  InstanceBlockDevice,
  InstanceCpuCounts,
  InstanceDetail,
  InstanceProfileOption,
  InstanceSecurityGroupRule,
  InstanceStateAction,
  InstanceSummary,
  InstanceUserData,
  MaintenanceOptionsInput,
  MetadataOptionsInput,
  PasswordData,
  PlacementInput,
  VolumeMetrics,
} from './instances-types';

const INSTANCES_PATH = '/ec2/instances';

function instancePath(instanceId: string, suffix = ''): string {
  return `${INSTANCES_PATH}/${encodeURIComponent(instanceId)}${suffix}`;
}

function put(instanceId: string, suffix: string, body: unknown): Promise<void> {
  return request<void>(instancePath(instanceId, suffix), { method: 'PUT', body });
}

function windowQuery(window: MetricTimeWindow): string {
  return new URLSearchParams({
    startTime: String(window.startTime.getTime()),
    endTime: String(window.endTime.getTime()),
    period: String(window.period),
  }).toString();
}

export const instancesApi = {
  listInstances: async (): Promise<InstanceSummary[]> =>
    (await request<{ instances: InstanceSummary[] }>(INSTANCES_PATH)).instances,

  getInstance: async (instanceId: string): Promise<InstanceDetail> =>
    (await request<{ instance: InstanceDetail }>(instancePath(instanceId))).instance,

  changeState: (action: InstanceStateAction, instanceIds: readonly string[]): Promise<void> =>
    request<void>(`${INSTANCES_PATH}/${action}`, { method: 'POST', body: { instanceIds } }),

  getUserData: (instanceId: string): Promise<InstanceUserData> =>
    request<InstanceUserData>(instancePath(instanceId, '/user-data')),

  /** Refused when the user data is no longer the `loaded` one that the dialog opened with. */
  setUserData: (instanceId: string, userData: string, loaded: InstanceUserData): Promise<void> =>
    put(instanceId, '/user-data', { userData, loaded }),

  setInstanceType: (instanceId: string, instanceType: string): Promise<void> =>
    put(instanceId, '/instance-type', { instanceType }),

  setTerminationProtection: (instanceId: string, enabled: boolean): Promise<void> =>
    put(instanceId, '/termination-protection', { enabled }),

  setShutdownBehavior: (instanceId: string, behavior: 'stop' | 'terminate'): Promise<void> =>
    put(instanceId, '/shutdown-behavior', { behavior }),

  setSourceDestCheck: (instanceId: string, enabled: boolean): Promise<void> =>
    put(instanceId, '/source-dest-check', { enabled }),

  /** `loadedGroupIds` are the groups the dialog opened with: groups added elsewhere stay. */
  setSecurityGroups: (
    instanceId: string,
    groupIds: readonly string[],
    loadedGroupIds: readonly string[],
  ): Promise<void> => put(instanceId, '/security-groups', { groupIds, loadedGroupIds }),

  setMetadataOptions: (instanceId: string, options: Partial<MetadataOptionsInput>): Promise<void> =>
    put(instanceId, '/metadata-options', options),

  setDetailedMonitoring: (instanceId: string, enabled: boolean): Promise<void> =>
    put(instanceId, '/monitoring', { enabled }),

  setStopProtection: (instanceId: string, enabled: boolean): Promise<void> =>
    put(instanceId, '/stop-protection', { enabled }),

  setCpuCredits: (instanceId: string, cpuCredits: CpuCredits): Promise<void> =>
    put(instanceId, '/credit-specification', { cpuCredits }),

  setMaintenanceOptions: (instanceId: string, options: MaintenanceOptionsInput): Promise<void> =>
    put(instanceId, '/maintenance-options', options),

  setPlacement: (instanceId: string, placement: PlacementInput): Promise<void> =>
    put(instanceId, '/placement', placement),

  setCapacityReservation: (
    instanceId: string,
    setting: CapacityReservationSettingInput,
  ): Promise<void> => put(instanceId, '/capacity-reservation', setting),

  setCpuOptions: (instanceId: string, counts: InstanceCpuCounts): Promise<void> =>
    put(instanceId, '/cpu-options', counts),

  setHostnameOptions: (instanceId: string, options: Partial<HostnameOptionsInput>): Promise<void> =>
    put(instanceId, '/hostname-options', options),

  setBandwidthWeighting: (
    instanceId: string,
    bandwidthWeighting: BandwidthWeighting,
  ): Promise<void> => put(instanceId, '/bandwidth', { bandwidthWeighting }),

  getPasswordData: async (instanceId: string): Promise<PasswordData> =>
    (await request<{ passwordData: PasswordData }>(instancePath(instanceId, '/password-data')))
      .passwordData,

  attachToAutoScalingGroup: (instanceId: string, groupName: string): Promise<void> =>
    request<void>(`/ec2/auto-scaling-groups/${encodeURIComponent(groupName)}/instances/attach`, {
      method: 'POST',
      body: { instanceIds: [instanceId] },
    }),

  /** null removes the instance profile. */
  setIamInstanceProfile: (instanceId: string, instanceProfileArn: string | null): Promise<void> =>
    put(instanceId, '/iam-instance-profile', { instanceProfileArn }),

  listInstanceProfiles: async (): Promise<InstanceProfileOption[]> =>
    (
      await request<{ instanceProfiles: InstanceProfileOption[] }>(
        `${INSTANCES_PATH}/instance-profiles`,
      )
    ).instanceProfiles,

  getConsoleOutput: async (instanceId: string): Promise<ConsoleOutput> =>
    (await request<{ consoleOutput: ConsoleOutput }>(instancePath(instanceId, '/console-output')))
      .consoleOutput,

  /** Base64 JPEG data. */
  getScreenshot: async (instanceId: string): Promise<string> =>
    (await request<{ screenshot: { imageData: string } }>(instancePath(instanceId, '/screenshot')))
      .screenshot.imageData,

  listSecurityGroupRules: async (instanceId: string): Promise<InstanceSecurityGroupRule[]> =>
    (
      await request<{ securityGroupRules: InstanceSecurityGroupRule[] }>(
        instancePath(instanceId, '/security-group-rules'),
      )
    ).securityGroupRules,

  listBlockDevices: async (instanceId: string): Promise<InstanceBlockDevice[]> =>
    (
      await request<{ blockDevices: InstanceBlockDevice[] }>(
        instancePath(instanceId, '/block-devices'),
      )
    ).blockDevices,

  /** The instance's AWS/EC2 metrics for the Monitoring tab, one series per graph. */
  getInstanceMetrics: async (
    instanceId: string,
    window: MetricTimeWindow,
  ): Promise<MetricSeries[]> => {
    return (
      await request<{ metrics: MetricSeries[] }>(
        instancePath(instanceId, `/metrics?${windowQuery(window)}`),
      )
    ).metrics;
  },

  /** The AWS/EBS metrics of the instance's volumes for the Storage tab. */
  getVolumeMetrics: async (
    instanceId: string,
    window: MetricTimeWindow,
  ): Promise<VolumeMetrics[]> =>
    (
      await request<{ volumeMetrics: VolumeMetrics[] }>(
        instancePath(instanceId, `/volume-metrics?${windowQuery(window)}`),
      )
    ).volumeMetrics,
};
