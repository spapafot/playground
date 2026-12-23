import { createResourceQueries } from '../resource-queries';
import { targetsApi } from './targets-api';

export const {
  useList: useTrafficMirrorTargets,
  useOne: useTrafficMirrorTarget,
  useCreate: useCreateTrafficMirrorTarget,
  useDelete: useDeleteTrafficMirrorTarget,
} = createResourceQueries({ area: 'traffic-mirror-targets', api: targetsApi });
