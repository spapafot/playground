import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import type { TrafficMirrorTargetSummary } from './targets-api';
import { useDeleteTrafficMirrorTarget } from './targets-queries';

export function useTrafficMirrorTargetActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<TrafficMirrorTargetSummary>> {
  const deletion = useDeleteTrafficMirrorTarget();
  return [
    manageTagsAction((target) => target.trafficMirrorTargetId, ['traffic-mirror-targets']),
    {
      id: 'delete',
      text: 'Delete traffic mirror target',
      renderDialog: ({ trafficMirrorTargetId }, close) => (
        <DeleteResourceModal
          resourceType="traffic mirror target"
          name={trafficMirrorTargetId}
          deletion={deletion}
          variables={trafficMirrorTargetId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
