import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { UNCHANGED } from '../components/changed-values';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { toListEditInput } from '../components/list-edit';
import {
  getAddressTypesError,
  getPrivateDnsError,
  selectedLoadBalancers,
} from './endpoint-service-form';
import { AcceptanceField, AddressTypesField, PrivateDnsFields } from './EndpointServiceFields';
import type { EndpointServiceSummary, ServiceIpAddressType } from './endpoint-services-api';
import {
  useDeleteEndpointService,
  useServiceLoadBalancers,
  useUpdateEndpointService,
  useVerifyPrivateDnsName,
} from './endpoint-services-queries';

interface ServiceDialogProps {
  service: EndpointServiceSummary;
  onDismiss: () => void;
}

/** What the dialogs that change a setting have in common. */
function useSettingDialog({ service: { serviceId }, onDismiss }: ServiceDialogProps) {
  return {
    confirmLabel: 'Save changes',
    action: useUpdateEndpointService(serviceId),
    successText: `Endpoint service ${serviceId} was modified.`,
    failureHeader: `Failed to modify ${serviceId}`,
    onDismiss,
  };
}

export function AcceptanceDialog(props: ServiceDialogProps) {
  const [wasRequired] = useState(props.service.acceptanceRequired);
  const [isRequired, setIsRequired] = useState(wasRequired);
  return (
    <ActionDialog
      {...useSettingDialog(props)}
      title="Modify endpoint acceptance setting"
      toInput={() => (isRequired === wasRequired ? UNCHANGED : { acceptanceRequired: isRequired })}
    >
      <AcceptanceField isRequired={isRequired} onChange={setIsRequired} />
    </ActionDialog>
  );
}

export function PrivateDnsDialog(props: ServiceDialogProps) {
  const [openedName] = useState(props.service.privateDnsName);
  const [draft, setDraft] = useState({ isEnabled: openedName !== null, name: openedName ?? '' });

  function toInput() {
    if (getPrivateDnsError(draft)) return null;
    const privateDnsName = draft.isEnabled ? draft.name.trim() : null;
    return privateDnsName === openedName ? UNCHANGED : { privateDnsName };
  }

  return (
    <ActionDialog {...useSettingDialog(props)} title="Modify private DNS name" toInput={toInput}>
      {(showErrors) => (
        <PrivateDnsFields value={draft} showErrors={showErrors} onChange={setDraft} />
      )}
    </ActionDialog>
  );
}

function isAddressType(value: string): value is ServiceIpAddressType {
  return value === 'ipv4' || value === 'ipv6';
}

export function AddressTypesDialog(props: ServiceDialogProps) {
  const { supportedIpAddressTypes, loadBalancerArns } = props.service;
  const { data: loadBalancers = [] } = useServiceLoadBalancers();
  const [previousTypes] = useState(supportedIpAddressTypes);
  const [values, setValues] = useState(previousTypes.filter(isAddressType));
  const errorText = getAddressTypesError(
    values,
    selectedLoadBalancers(loadBalancers, loadBalancerArns),
  );
  return (
    <ActionDialog
      {...useSettingDialog(props)}
      title="Modify supported IP address types"
      toInput={() =>
        errorText
          ? null
          : toListEditInput(previousTypes, values, (edit) => ({ supportedIpAddressTypes: edit }))
      }
    >
      {(showErrors) => (
        <AddressTypesField
          values={values}
          errorText={showErrors ? errorText : undefined}
          onChange={setValues}
        />
      )}
    </ActionDialog>
  );
}

export function VerifyDomainDialog({ service, onDismiss }: ServiceDialogProps) {
  const { serviceId, privateDnsName, privateDnsVerification: record } = service;
  return (
    <ActionDialog
      title="Verify domain ownership for private DNS name"
      confirmLabel="Verify"
      action={useVerifyPrivateDnsName()}
      toInput={() => serviceId}
      successText={`The verification of ${privateDnsName} was started.`}
      failureHeader={`Failed to verify ${privateDnsName}`}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <EmulatorLimitAlert limit="domain-verification" />
        <Box>Add this record to the DNS server of {privateDnsName}, then start the check.</Box>
        <KeyValuePairs
          columns={1}
          items={[
            { label: 'Record type', value: formatValue(record?.type) },
            {
              label: 'Record name',
              value: record?.name ? (
                <CopyableValue label="Record name" value={record.name} />
              ) : (
                MISSING_VALUE
              ),
            },
            {
              label: 'Record value',
              value: record?.value ? (
                <CopyableValue label="Record value" value={record.value} />
              ) : (
                MISSING_VALUE
              ),
            },
          ]}
        />
      </SpaceBetween>
    </ActionDialog>
  );
}

interface DeleteDialogProps extends ServiceDialogProps {
  onDeleted?: () => void;
}

export function DeleteDialog({ service, onDismiss, onDeleted }: DeleteDialogProps) {
  return (
    <DeleteResourceModal
      resourceType="endpoint service"
      name={service.serviceId}
      deletion={useDeleteEndpointService()}
      variables={service.serviceId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Reject its pending endpoint connections and delete the endpoints of the accepted ones first.
      Its load balancers stay.
    </DeleteResourceModal>
  );
}
