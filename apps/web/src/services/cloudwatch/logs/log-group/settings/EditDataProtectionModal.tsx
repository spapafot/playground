import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEditForm } from '../../../../../api/use-edit-form';
import { ChangedElsewhereAlert } from '../../../../../components/ChangedElsewhereAlert';
import { ChangedFieldsAlert } from '../../../../../components/ChangedFieldsAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { isSameValue } from '../../../../../utils/changed-fields';
import type { FieldTexts } from '../../../../../utils/edited-form';
import { useLogGroups } from '../../logs-queries';
import { DATA_IDENTIFIER_LABELS } from './data-identifiers';
import { logSettingsQueryKeys, useSaveDataProtectionPolicy } from './log-settings-queries';
import {
  type DataProtectionPolicy,
  type DataProtectionPolicyInput,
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

function toPolicyInput(policy: DataProtectionPolicy | null): DataProtectionPolicyInput {
  return {
    dataIdentifiers: (policy?.dataIdentifiers ?? []).filter(isManagedIdentifier),
    auditLogGroupName: policy?.auditLogGroupName ?? null,
  };
}

/** What the fields say, to name the stored values that a save replaces. */
function describePolicy(policy: DataProtectionPolicyInput): FieldTexts {
  return {
    'Managed data identifiers': policy.dataIdentifiers
      .map((name) => DATA_IDENTIFIER_LABELS[name] ?? name)
      .join(', '),
    'Audit destination': policy.auditLogGroupName ?? '',
  };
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
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    logSettingsQueryKeys.dataProtection(logGroupName),
    policy,
    toPolicyInput,
    { describe: describePolicy },
  );
  // The dialog keeps its title when the policy is created or deleted elsewhere
  const [isEdit] = useState(policy !== null);
  const [identifiersError, setIdentifiersError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();

  const destinationOptions = [
    NO_DESTINATION,
    ...(logGroups.data ?? [])
      .filter((group) => group.name !== logGroupName)
      .map((group) => ({ value: group.name, label: group.name })),
  ];
  const selectedDestination = values.auditLogGroupName
    ? { value: values.auditLogGroupName, label: values.auditLogGroupName }
    : NO_DESTINATION;
  const otherIdentifiers = (state?.dataIdentifiers ?? []).filter(
    (name) => !isManagedIdentifier(name),
  );

  function submit(): void {
    if (values.dataIdentifiers.length + otherIdentifiers.length === 0) {
      setIdentifiersError('Choose at least one data identifier.');
      return;
    }
    setIdentifiersError(undefined);
    setFormError(undefined);
    if (state && isSameValue(values, opened)) {
      onDismiss();
      return;
    }
    save.mutate(
      { policy: values, loaded: state?.document ?? null },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The data protection policy of ${logGroupName} was saved.`,
          });
          onDismiss();
        },
        onError: (error) => {
          if (!reloadAfter(error)) setFormError(error.message);
        },
      },
    );
  }

  return (
    <Modal
      visible
      size="medium"
      header={isEdit ? 'Edit data protection policy' : 'Create data protection policy'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              {isEdit ? 'Save' : 'Activate data protection'}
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
            constraintText={
              otherIdentifiers.length > 0
                ? `The policy also covers ${otherIdentifiers.join(', ')}. A save keeps that.`
                : undefined
            }
            errorText={identifiersError}
          >
            <Multiselect
              selectedOptions={IDENTIFIER_OPTIONS.filter((option) =>
                values.dataIdentifiers.includes(option.value),
              )}
              options={IDENTIFIER_OPTIONS}
              placeholder="Choose data identifiers"
              onChange={({ detail }) =>
                change({
                  dataIdentifiers: detail.selectedOptions
                    .map((option) => option.value ?? '')
                    .filter(isManagedIdentifier),
                })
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
              onChange={({ detail }) =>
                change({ auditLogGroupName: detail.selectedOption.value || null })
              }
            />
          </FormField>
          {hasChanged && state && (
            <ChangedFieldsAlert setting="The data protection policy" replaced={replaced} />
          )}
          {hasChanged && !state && (
            <ChangedElsewhereAlert setting="The data protection policy">
              The policy was deleted. Saving again creates a policy with these settings only.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
