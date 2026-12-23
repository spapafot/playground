import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { sessionsApi, type TrafficMirrorSessionSettings } from './sessions-api';

const AREA = 'traffic-mirror-sessions';

export const {
  useList: useTrafficMirrorSessions,
  useOne: useTrafficMirrorSession,
  useCreate: useCreateTrafficMirrorSession,
  useDelete: useDeleteTrafficMirrorSession,
} = createResourceQueries({ area: AREA, api: sessionsApi });

export function useUpdateTrafficMirrorSession(sessionId: string) {
  return useVpcMutation(
    (settings: TrafficMirrorSessionSettings) => sessionsApi.update(sessionId, settings),
    { vpc: [AREA] },
  );
}
