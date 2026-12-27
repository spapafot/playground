import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';
import type { KmsKeyDraft } from './kms-key-draft';

export interface KmsKeyFieldsProps {
  value: KmsKeyDraft;
  onChange: (value: KmsKeyDraft) => void;
  errorText?: string;
}

/** "Customize encryption settings (advanced)" and the key that it asks for. */
export function KmsKeyFields({ value, onChange, errorText }: KmsKeyFieldsProps) {
  return (
    <SpaceBetween size="m">
      <Checkbox
        checked={value.usesCustomKey}
        description="To use the default key, clear this option."
        onChange={({ detail }) => onChange({ ...value, usesCustomKey: detail.checked })}
      >
        Customize encryption settings (advanced)
      </Checkbox>
      {value.usesCustomKey && (
        <KmsKeyField
          label="Choose an AWS KMS key"
          description="Choose a key or enter its ARN."
          value={value.kmsKeyArn}
          errorText={errorText}
          onChange={(kmsKeyArn) => onChange({ ...value, kmsKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}
