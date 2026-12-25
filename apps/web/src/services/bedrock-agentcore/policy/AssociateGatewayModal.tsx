import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { describeFailure, useNotifications } from '../../../shell/notifications';
import { updateFailure } from '../components/update-failure';
import { useGateway, useGateways } from '../tools/tools-queries';
import type { Gateway } from '../tools/tools-types';
import { formatPolicyEngineMode, POLICY_LIMITATION, policyEngineId } from './policy-format';
import { usePolicyEngines, useSetPolicyEngine } from './policy-queries';
import type { AssociatedGateway, PolicyEngine, PolicyEngineMode } from './policy-types';

interface AssociateGatewayModalProps {
  /** Chosen in the dialog without it. */
  engine?: Pick<PolicyEngine, 'id' | 'arn' | 'name'>;
  /** To change the mode of a gateway that the policy engine already has. */
  gateway?: AssociatedGateway;
  onDismiss: () => void;
}

const MODE_ITEMS = [
  {
    value: 'LOG_ONLY',
    label: formatPolicyEngineMode('LOG_ONLY'),
    description: 'Evaluate and trace decisions without enforcement.',
  },
  {
    value: 'ENFORCE',
    label: formatPolicyEngineMode('ENFORCE'),
    description: 'Allow or deny AI agent and tool calls based on policy decisions.',
  },
];

function toOption({ id, arn, name }: { id: string; arn?: string; name: string }) {
  return { value: arn ?? id, label: name, description: id };
}

function selectedOption(value: string, options: readonly SelectProps.Option[]) {
  return options.find((option) => option.value === value) ?? null;
}

/** What the save takes away from the gateway, as it is now. */
function replacedText({ policyEngine }: Gateway, engineArn: string): string | null {
  if (!policyEngine) return null;
  const mode = formatPolicyEngineMode(policyEngine.mode);
  if (policyEngine.arn === engineArn) {
    return `The gateway already has this policy engine, with the enforcement mode ${mode}.`;
  }
  return `The gateway has the policy engine ${policyEngineId(policyEngine.arn)} with the enforcement mode ${mode}. A gateway takes one, so the new one replaces it.`;
}

/**
 * Built without a capture. The policy engine and its mode are one unit: the save names the ones
 * that the dialog shows as current, and is refused when the gateway has others by then. Mount it
 * only while it is open.
 */
export function AssociateGatewayModal({ engine, gateway, onDismiss }: AssociateGatewayModalProps) {
  const { notify } = useNotifications();
  const setPolicyEngine = useSetPolicyEngine();
  const engines = usePolicyEngines();
  const gateways = useGateways();
  const [engineArn, setEngineArn] = useState(engine?.arn ?? '');
  const [gatewayId, setGatewayId] = useState(gateway?.id ?? '');
  const [chosenMode, setChosenMode] = useState<PolicyEngineMode | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const chosen = useGateway(gatewayId);
  const stored = freshData(chosen);
  const storedMode =
    stored?.policyEngine?.arn === engineArn ? stored.policyEngine.mode : gateway?.mode;
  // The row that opened the dialog can be older than the gateway, so its mode only fills the gap
  const mode = chosenMode ?? storedMode ?? 'LOG_ONLY';
  const engineOptions = engine ? [toOption(engine)] : (engines.data ?? []).map(toOption);
  const gatewayOptions = (gateways.data ?? []).map(({ id, name }) => toOption({ id, name }));
  const replaced = stored && replacedText(stored, engineArn);
  const { error } = setPolicyEngine;
  const hasChanged = isChangedSinceOpened(error);

  function save(): void {
    setHasSubmitted(true);
    if (!engineArn || !stored) return;
    const { name, policyEngine } = stored;
    const isUntouched = gateway !== undefined && chosenMode === null;
    if (isUntouched || (policyEngine?.arn === engineArn && policyEngine.mode === mode)) {
      onDismiss();
      return;
    }
    setPolicyEngine.mutate(
      { gatewayId, policyEngine: { arn: engineArn, mode }, loaded: { policyEngine } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Policy engine of gateway ${name} updated.` });
          onDismiss();
        },
      },
    );
  }

  function failure() {
    if (error && !hasChanged) return updateFailure(error, `gateway ${stored?.name ?? gatewayId}`);
    return chosen.error ? describeFailure(chosen.error, 'Failed to load the gateway') : undefined;
  }

  return (
    <FormModal
      header={gateway ? 'Edit enforcement mode' : 'Associate Gateway'}
      saveLabel={gateway ? undefined : 'Associate'}
      saving={setPolicyEngine.isPending || (gatewayId !== '' && !stored && !chosen.error)}
      error={failure()}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Alert type="info">{POLICY_LIMITATION}</Alert>
        <FormField
          label="Policy engine"
          errorText={hasSubmitted && !engineArn ? 'Choose a policy engine.' : undefined}
        >
          <Select
            ariaLabel="Policy engine"
            selectedOption={selectedOption(engineArn, engineOptions)}
            options={engineOptions}
            disabled={engine !== undefined}
            statusType={engines.isPending ? 'loading' : engines.error ? 'error' : 'finished'}
            loadingText="Loading policy engines"
            errorText="The policy engines could not be loaded."
            empty="No policy engines"
            placeholder="Choose a policy engine"
            onChange={({ detail }) => setEngineArn(detail.selectedOption.value ?? '')}
          />
        </FormField>
        <FormField
          label="Gateway"
          errorText={hasSubmitted && !gatewayId ? 'Choose a gateway.' : undefined}
        >
          <Select
            ariaLabel="Gateway"
            selectedOption={gateway ? toOption(gateway) : selectedOption(gatewayId, gatewayOptions)}
            options={gatewayOptions}
            disabled={gateway !== undefined}
            statusType={gateways.isPending ? 'loading' : gateways.error ? 'error' : 'finished'}
            loadingText="Loading gateways"
            errorText="The gateways could not be loaded."
            empty="No gateways"
            placeholder="Choose a gateway"
            onChange={({ detail }) => {
              setPolicyEngine.reset();
              setGatewayId(detail.selectedOption.value ?? '');
            }}
          />
        </FormField>
        <FormField label="Enforcement mode">
          <RadioGroup
            ariaLabel="Enforcement mode"
            value={mode}
            items={MODE_ITEMS}
            onChange={({ detail }) => setChosenMode(detail.value as PolicyEngineMode)}
          />
        </FormField>
        {hasChanged && (
          <ChangedElsewhereAlert setting="The policy engine of the gateway">
            {replaced ?? 'The gateway has no policy engine now.'} Save again to use yours.
          </ChangedElsewhereAlert>
        )}
        {!hasChanged && replaced && <Alert type="warning">{replaced}</Alert>}
      </SpaceBetween>
    </FormModal>
  );
}
