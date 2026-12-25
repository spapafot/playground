import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { KmsKeyField } from '../../../../components/KmsKeyField';
import type { ModelKeyDraft } from './model-key';

interface ModelKeyFieldProps {
  value: ModelKeyDraft;
  onChange: (value: ModelKeyDraft) => void;
  errorText?: string | null;
}

/** The console's "KMS key selection": which key encrypts the custom model. */
export function ModelKeyField({ value, onChange, errorText }: ModelKeyFieldProps) {
  return (
    <SpaceBetween size="m">
      <SpaceBetween direction="horizontal" size="xs">
        <Checkbox
          checked={value.usesCustomKey}
          onChange={({ detail }) => onChange({ ...value, usesCustomKey: detail.checked })}
        >
          KMS key selection
        </Checkbox>
        <InfoLink topic="KMS key selection" />
      </SpaceBetween>
      {value.usesCustomKey && (
        <KmsKeyField
          label="Choose an AWS KMS key"
          description="This key will be used for model encryption instead of the default key."
          value={value.kmsKeyArn}
          errorText={errorText ?? undefined}
          onChange={(kmsKeyArn) => onChange({ ...value, kmsKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}
