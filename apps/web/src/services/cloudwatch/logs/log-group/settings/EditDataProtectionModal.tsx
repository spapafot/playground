import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../../../shell/notifications';
import { useLogGroups } from '../../logs-queries';
import { DATA_IDENTIFIER_LABELS } from './data-identifiers';
import { useSaveDataProtectionPolicy } from './log-settings-queries';
import {
  type DataProtectionPolicy,
  MANAGED_DATA_IDENTIFIERS,
  type ManagedDataIdentifier,
} from './log-settings-types';

const NO_DESTINATION = { value: '', label: 'No audit destination' };

const IDENTIFIER_OPTIONS = MANAGED_DATA_IDENTIFIERS.map((name) => ({
  value: name,
  label: DATA_IDENTIFIER_LABELS[name] ?? name,
}));

function isManagedIdentifier(name: string): name is ManagedDataIdentifier {
  return (MANAGED_DATA_IDENTIFIERS as readonly string[]).includes(name);
}

interface EditDataProtectionModalProps {
  logGroupName: string;
  policy: DataProtectionPolicy | null;
  onDismiss: () => void;
}

/** Built without a capture: the identifiers to mask and the log group that receives findings. */
export function EditDataProtectionModal({
  logGroupName,
  policy,
  onDismiss,
}: EditDataProtectionModalProps) {
  const { notify } = useNotifications();
  const save = useSaveDataProtectionPolicy(logGroupName);
  const logGroups = useLogGroups();
  const [identifiers, setIdentifiers] = useState<ManagedDataIdentifier[]>(
    (policy?.dataIdentifiers ?? []).filter(isManagedIdentifier),
  );
  const [auditLogGroupName, setAuditLogGroupName] = useState(policy?.auditLogGroupName ?? '');
  const [identifiersError, setIdentifiersError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();

  const destinationOptions = [
    NO_DESTINATION,
    ...(logGroups.data ?? [])
      .filter((group) => group.name !== logGroupName)
      .map((group) => ({ value: group.name, label: group.name })),
  ];
  const selectedDestination = auditLogGroupName
    ? { value: auditLogGroupName, label: auditLogGroupName }
    : NO_DESTINATION;

  function submit(): void {
    if (identifiers.length === 0) {
      setIdentifiersError('Choose at least one data identifier.');
      return;
    }
    setIdentifiersError(undefined);
    setFormError(undefined);
    save.mutate(
      { dataIdentifiers: identifiers, auditLogGroupName: auditLogGroupName || null },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The data protection policy of ${logGroupName} was saved.`,
          });
          onDismiss();
        },
        onError: (error) => setFormError(error.message),
      },
    );
  }

  return (
    <Modal
      visible
      size="medium"
      header={policy ? 'Edit data protection policy' : 'Create data protection policy'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              {policy ? 'Save' : 'Activate data protection'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <SpaceBetween size="l">
          <FormField
            label="Managed data identifiers"
            description="The types of sensitive data to mask. Events ingested before the policy are not masked."
            errorText={identifiersError}
          >
            <Multiselect
              selectedOptions={IDENTIFIER_OPTIONS.filter((option) =>
                identifiers.includes(option.value),
              )}
              options={IDENTIFIER_OPTIONS}
              placeholder="Choose data identifiers"
              onChange={({ detail }) =>
                setIdentifiers(
                  detail.selectedOptions
                    .map((option) => option.value ?? '')
                    .filter(isManagedIdentifier),
                )
              }
            />
          </FormField>
          <FormField
            label="Audit destination - optional"
            description="The log group that receives a finding for each event with sensitive data."
          >
            <Select
              selectedOption={selectedDestination}
              options={destinationOptions}
              filteringType="auto"
              statusType={logGroups.isPending ? 'loading' : 'finished'}
              loadingText="Loading log groups"
              onChange={({ detail }) => setAuditLogGroupName(detail.selectedOption.value ?? '')}
            />
          </FormField>
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
