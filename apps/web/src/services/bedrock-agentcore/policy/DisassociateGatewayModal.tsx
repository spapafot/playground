import SpaceBetween from '@cloudscape-design/components/space-between';

import { isChangedSinceOpened } from '../../../api/client';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { updateFailure } from '../components/update-failure';
import { useGateway } from '../tools/tools-queries';
import { formatPolicyEngineMode } from './policy-format';
import { useSetPolicyEngine } from './policy-queries';
import type { AssociatedGateway, PolicyEngine } from './policy-types';

interface DisassociateGatewayModalProps {
  engine: Pick<PolicyEngine, 'arn' | 'name'> & { isDeleted?: boolean };
  gateway: Pick<AssociatedGateway, 'id' | 'name'>;
  onDismiss: () => void;
}

/**
 * Built without a capture. It takes away only the policy engine that it names: a gateway that was
 * given another one meanwhile keeps that one.
 */
export function DisassociateGatewayModal({
  engine,
  gateway,
  onDismiss,
}: DisassociateGatewayModalProps) {
  const { notify } = useNotifications();
  const setPolicyEngine = useSetPolicyEngine();
  const { data: current } = useGateway(gateway.id);
  const { error } = setPolicyEngine;
  const hasChanged = isChangedSinceOpened(error);
  const hasEngine = current?.policyEngine?.arn === engine.arn;

  function save(): void {
    if (!current) return;
    setPolicyEngine.mutate(
      {
        gatewayId: gateway.id,
        policyEngine: null,
        loaded: { policyEngine: current.policyEngine },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Gateway ${gateway.name} no longer uses policy engine ${engine.name}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Disassociate gateway"
      saveLabel="Disassociate"
      saving={setPolicyEngine.isPending}
      saveDisabled={!hasEngine}
      error={error && !hasChanged ? updateFailure(error, `gateway ${gateway.name}`) : undefined}
      onSave={save}
      onDismiss={onDismiss}
    >
      {current && !hasEngine ? (
        <>
          Gateway <b>{gateway.name}</b> does not use policy engine <b>{engine.name}</b> any more.
        </>
      ) : (
        <SpaceBetween size="l">
          <span>
            Take policy engine <b>{engine.name}</b> away from gateway <b>{gateway.name}</b>?{' '}
            {engine.isDeleted
              ? 'The policy engine itself was deleted.'
              : 'The policy engine and its policies stay.'}
          </span>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The policy engine of the gateway">
              Its enforcement mode is now{' '}
              {formatPolicyEngineMode(current?.policyEngine?.mode ?? null)}. Choose Disassociate
              again to go on.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      )}
    </FormModal>
  );
}
