import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { NameAndTagsInput } from '../components/CreateResourceForm';
import { createResourceApi } from '../resource-api';

/** Mirrors TrafficMirrorSessionSummary of /api/vpc/traffic-mirror-sessions. */
export interface TrafficMirrorSessionSummary {
  trafficMirrorSessionId: string;
  name: string | null;
  description: string | null;
  /** The mirror source. */
  networkInterfaceId: string | null;
  trafficMirrorTargetId: string | null;
  trafficMirrorFilterId: string | null;
  sessionNumber: number | null;
  /** The VXLAN ID (VNI). */
  virtualNetworkId: number | null;
  /** Bytes of each packet; null for the entire packet. */
  packetLength: number | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface TrafficMirrorSessionSettings {
  trafficMirrorTargetId: string;
  trafficMirrorFilterId: string;
  sessionNumber: number;
  /** null lets AWS choose. */
  virtualNetworkId: number | null;
  packetLength: number | null;
  description: string | null;
}

export type CreateTrafficMirrorSessionInput = TrafficMirrorSessionSettings &
  NameAndTagsInput & { networkInterfaceId: string };

const resourceApi = createResourceApi<TrafficMirrorSessionSummary, CreateTrafficMirrorSessionInput>(
  {
    segment: 'traffic-mirror-sessions',
    singular: 'trafficMirrorSession',
    plural: 'trafficMirrorSessions',
  },
);

export const sessionsApi = {
  ...resourceApi,
  /** The API keeps the settings that are left out. */
  update: (sessionId: string, changes: Partial<TrafficMirrorSessionSettings>): Promise<void> =>
    request<void>(resourceApi.pathOf(sessionId), { method: 'PATCH', body: changes }),
};
