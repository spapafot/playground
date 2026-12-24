import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { ActionModal } from '../network-interfaces/ActionModal';
import { changedFields } from '../../../utils/changed-fields';
import { wholeNumberError } from '../shared/whole-number';
import { MAX_FLEET_CAPACITY } from './spot-fleet-draft';
import { isBelowTarget } from './spot-request-rules';
import type { SpotRequest } from './spot-request-types';
import { spotRequestsApi } from './spot-requests-api';
import { useSpotRequest, useSpotRequestChange } from './spot-requests-queries';

/** The policy of a fleet that leaves the instances above its target capacity running. */
const KEEP_EXCESS_CAPACITY = 'noTermination';

interface SpotRequestModalProps {
  request: SpotRequest;
  onDismiss: () => void;
}

export function ModifyTargetCapacityModal({ request, onDismiss }: SpotRequestModalProps) {
  const { notify } = useNotifications();
  const current = useSpotRequest(request.requestId);
  // Read again on opening: a lower capacity ends instances or not by the setting shown here
  const fleet = current.isFetchedAfterMount ? current.data?.fleet : undefined;
  const loaded = {
    targetCapacity: fleet?.targetCapacity ?? 0,
    terminateExcess: fleet?.excessCapacityTermination !== KEEP_EXCESS_CAPACITY,
  };
  const [typedCapacity, setTypedCapacity] = useState<string | null>(null);
  const [chosenTermination, setChosenTermination] = useState<boolean | null>(null);
  const capacity = typedCapacity ?? String(loaded.targetCapacity);
  const terminateExcess = chosenTermination ?? loaded.terminateExcess;
  const edited = changedFields(loaded, { targetCapacity: Number(capacity), terminateExcess });
  const hasChanged = Object.keys(edited).length > 0;
  // The emulator fills a fleet below its target when it gets the same capacity again
  const canFill = current.data !== undefined && isBelowTarget(current.data);
  const change = hasChanged ? edited : { targetCapacity: loaded.targetCapacity };
  const modify = useSpotRequestChange(() => spotRequestsApi.modifyFleet(request.requestId, change));
  const error = wholeNumberError(capacity, 0, MAX_FLEET_CAPACITY);
  const isLower = !error && Number(capacity) < (fleet?.fulfilledCapacity ?? 0);

  return (
    <ActionModal
      header="Modify target capacity"
      confirmLabel="Submit"
      loading={modify.isPending}
      error={modify.error ?? current.error}
      confirmDisabled={!fleet || Boolean(error) || (!hasChanged && !canFill)}
      onConfirm={() =>
        modify.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully modified the target capacity of ${request.requestId}`,
            });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Request ID">
          <Box>{request.requestId}</Box>
        </FormField>
        {!fleet && !current.error && <LoadingState text="Loading the fleet's settings" />}
        {fleet && (
          <SpaceBetween size="l">
            <FormField
              label="New target capacity"
              description="The number of instances, or of vCPUs when the fleet counts its capacity in vCPUs."
              errorText={error}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={capacity}
                onChange={({ detail }) => setTypedCapacity(detail.value)}
              />
            </FormField>
            <Checkbox
              checked={terminateExcess}
              description={
                isLower && !terminateExcess
                  ? 'The instances above the new target capacity keep running.'
                  : 'Ends the instances above the new target capacity.'
              }
              onChange={({ detail }) => setChosenTermination(detail.checked)}
            >
              Terminate instances
            </Checkbox>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </ActionModal>
  );
}

export function CancelSpotRequestModal({ request, onDismiss }: SpotRequestModalProps) {
  const { notify } = useNotifications();
  const [terminateInstances, setTerminateInstances] = useState(true);
  const cancel = useSpotRequestChange(() =>
    spotRequestsApi.cancel({ requestIds: [request.requestId], terminateInstances }),
  );

  return (
    <ActionModal
      header="Cancel Spot request"
      confirmLabel="Confirm"
      dismissLabel="Close"
      loading={cancel.isPending}
      error={cancel.error}
      onConfirm={() =>
        cancel.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully cancelled the Spot request ${request.requestId}`,
            });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Are you sure that you want to cancel the Spot request <b>{request.requestId}</b>? The
          cancelled request stays in the list.
        </Box>
        <Checkbox
          checked={terminateInstances}
          description="Otherwise the instances keep running until you terminate them."
          onChange={({ detail }) => setTerminateInstances(detail.checked)}
        >
          Terminate instances
        </Checkbox>
      </SpaceBetween>
    </ActionModal>
  );
}
