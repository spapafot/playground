import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { trafficMirrorSessionPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './session-form';
import type { TrafficMirrorSessionSummary } from './sessions-api';
import { useDeleteTrafficMirrorSession } from './sessions-queries';

export function useTrafficMirrorSessionActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<TrafficMirrorSessionSummary>> {
  const navigate = useNavigate();
  const deletion = useDeleteTrafficMirrorSession();
  return [
    {
      id: 'modify',
      text: MODIFY_TITLE,
      onSelect: ({ trafficMirrorSessionId }) =>
        navigate(trafficMirrorSessionPaths.subpage(trafficMirrorSessionId, MODIFY_SEGMENT)),
    },
    manageTagsAction((session) => session.trafficMirrorSessionId, ['traffic-mirror-sessions']),
    {
      id: 'delete',
      text: 'Delete traffic mirror session',
      renderDialog: ({ trafficMirrorSessionId }, close) => (
        <DeleteResourceModal
          resourceType="traffic mirror session"
          name={trafficMirrorSessionId}
          deletion={deletion}
          variables={trafficMirrorSessionId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
