import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { filtersApi } from './filters-api';

const AREA = 'traffic-mirror-filters';

export const {
  useList: useTrafficMirrorFilters,
  useOne: useTrafficMirrorFilter,
  useCreate: useCreateTrafficMirrorFilter,
  useDelete: useDeleteTrafficMirrorFilter,
} = createResourceQueries({ area: AREA, api: filtersApi });

/** A change to the network services or the rules of a filter. */
export function useTrafficMirrorFilterChange<Input>(change: (input: Input) => Promise<unknown>) {
  return useVpcMutation(change, { vpc: [AREA] });
}
