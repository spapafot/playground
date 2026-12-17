import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { TableEncryptionDraft } from './table-encryption-draft';
import { TableEncryptionFields } from './TableEncryptionFields';

const ENABLED_VALUE = 'enabled';
const DISABLED_VALUE = 'disabled';

interface InventoryTableFieldsProps {
  isEnabled: boolean;
  onEnabledChange: (isEnabled: boolean) => void;
  encryption: TableEncryptionDraft;
  onEncryptionChange: (encryption: TableEncryptionDraft) => void;
  /** Off while the table exists: its encryption can't be changed. */
  canSetEncryption: boolean;
  showErrors: boolean;
}

export function InventoryTableFields({
  isEnabled,
  onEnabledChange,
  encryption,
  onEncryptionChange,
  canSetEncryption,
  showErrors,
}: InventoryTableFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Configuration status">
        <RadioGroup
          value={isEnabled ? ENABLED_VALUE : DISABLED_VALUE}
          items={[
            { value: DISABLED_VALUE, label: 'Disabled' },
            { value: ENABLED_VALUE, label: 'Enabled' },
          ]}
          onChange={({ detail }) => onEnabledChange(detail.value === ENABLED_VALUE)}
        />
      </FormField>
      {isEnabled && canSetEncryption && (
        <TableEncryptionFields
          value={encryption}
          onChange={onEncryptionChange}
          showErrors={showErrors}
        />
      )}
    </SpaceBetween>
  );
}
