import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ActionDialog } from '../components/ActionDialog';
import { UNCHANGED } from '../components/changed-values';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { filtersApi, type TrafficMirrorFilterSummary } from './filters-api';
import { useDeleteTrafficMirrorFilter, useTrafficMirrorFilterChange } from './filters-queries';
import { NetworkServicesField } from './NetworkServicesField';

const NETWORK_SERVICES_TITLE = 'Modify network services';

interface NetworkServicesDialogProps {
  filter: TrafficMirrorFilterSummary;
  onDismiss: () => void;
}

function NetworkServicesDialog({ filter, onDismiss }: NetworkServicesDialogProps) {
  const { trafficMirrorFilterId } = filter;
  const [didMirrorDns] = useState(filter.mirrorsAmazonDns);
  const [mirrorsAmazonDns, setMirrorsAmazonDns] = useState(didMirrorDns);
  return (
    <ActionDialog
      title={NETWORK_SERVICES_TITLE}
      confirmLabel="Save changes"
      action={useTrafficMirrorFilterChange((change: { mirrorsAmazonDns: boolean }) =>
        filtersApi.updateNetworkServices(trafficMirrorFilterId, change),
      )}
      toInput={() => (mirrorsAmazonDns === didMirrorDns ? UNCHANGED : { mirrorsAmazonDns })}
      successText={`The network services of ${trafficMirrorFilterId} were modified.`}
      failureHeader={`Failed to modify ${trafficMirrorFilterId}`}
      onDismiss={onDismiss}
    >
      <NetworkServicesField mirrorsAmazonDns={mirrorsAmazonDns} onChange={setMirrorsAmazonDns} />
    </ActionDialog>
  );
}

export function useTrafficMirrorFilterActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<TrafficMirrorFilterSummary>> {
  const deletion = useDeleteTrafficMirrorFilter();
  return [
    {
      id: 'network-services',
      text: NETWORK_SERVICES_TITLE,
      renderDialog: (filter, close) => <NetworkServicesDialog filter={filter} onDismiss={close} />,
    },
    manageTagsAction((filter) => filter.trafficMirrorFilterId, ['traffic-mirror-filters']),
    {
      id: 'delete',
      text: 'Delete traffic mirror filter',
      renderDialog: ({ trafficMirrorFilterId }, close) => (
        <DeleteResourceModal
          resourceType="traffic mirror filter"
          name={trafficMirrorFilterId}
          deletion={deletion}
          variables={trafficMirrorFilterId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
