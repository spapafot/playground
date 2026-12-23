import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useFormFlash } from '../components/use-form-flash';
import { useVpc } from '../vpcs/vpcs-queries';
import { privateDnsError } from './endpoint-form';
import type { EndpointSummary, UpdateEndpointInput } from './endpoints-api';
import { useUpdateEndpoint } from './endpoints-queries';

interface EndpointSettingModalProps {
  endpointId: string;
  title: string;
  /** In running text, for the messages. */
  settingLabel: string;
  checkboxLabel: string;
  description: string;
  isOn: boolean;
  toInput: (isOn: boolean) => UpdateEndpointInput;
  /** Why the setting cannot be on. */
  enableError?: string;
  onDismiss: () => void;
}

/** A dialog for one on/off setting of an endpoint. */
function EndpointSettingModal({
  endpointId,
  title,
  settingLabel,
  checkboxLabel,
  description,
  isOn,
  toInput,
  enableError,
  onDismiss,
}: EndpointSettingModalProps) {
  const flash = useFormFlash(`vpc-endpoint-setting-${endpointId}`);
  const update = useUpdateEndpoint(endpointId);
  const [wasOn] = useState(isOn);
  const [isChecked, setIsChecked] = useState(wasOn);
  const error = isChecked ? enableError : undefined;

  function save(): void {
    if (isChecked === wasOn) {
      onDismiss();
      return;
    }
    update.mutate(toInput(isChecked), {
      onSuccess: () => {
        flash.reportSuccess(
          `The ${settingLabel} of endpoint ${endpointId} was turned ${isChecked ? 'on' : 'off'}.`,
        );
        onDismiss();
      },
      onError: (failure) => {
        flash.reportFailure(failure, `Failed to update the ${settingLabel}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={update.isPending}
              disabled={error !== undefined}
              onClick={save}
            >
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Checkbox
          checked={isChecked}
          description={description}
          onChange={({ detail }) => setIsChecked(detail.checked)}
        >
          {checkboxLabel}
        </Checkbox>
        {error && <Alert type="warning">{error}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

interface EndpointModalProps {
  endpoint: EndpointSummary;
  onDismiss: () => void;
}

export function PrivateDnsModal({ endpoint, onDismiss }: EndpointModalProps) {
  const vpc = useVpc(endpoint.vpcId ?? '');
  return (
    <EndpointSettingModal
      endpointId={endpoint.endpointId}
      title="Modify private DNS name"
      settingLabel="private DNS name"
      checkboxLabel="Enable for this endpoint"
      description="Requests from the VPC to the service's own DNS name then go through the endpoint."
      isOn={endpoint.privateDnsEnabled}
      enableError={endpoint.privateDnsEnabled ? undefined : privateDnsError(vpc.data)}
      toInput={(privateDnsEnabled) => ({ privateDnsEnabled })}
      onDismiss={onDismiss}
    />
  );
}

export function PreserveClientIpModal({ endpoint, onDismiss }: EndpointModalProps) {
  return (
    <EndpointSettingModal
      endpointId={endpoint.endpointId}
      title="Modify client IP preservation"
      settingLabel="client IP preservation"
      checkboxLabel="Preserve Client IP"
      description="The instance sees the client's address as the source of a connection. Otherwise it sees the address of the endpoint."
      isOn={endpoint.preserveClientIp === true}
      toInput={(preserveClientIp) => ({ preserveClientIp })}
      onDismiss={onDismiss}
    />
  );
}
