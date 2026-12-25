import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';
import type { KmsKeyDraft } from './kms-key-draft';

interface KmsKeySelectionProps {
  value: KmsKeyDraft;
  onChange: (value: KmsKeyDraft) => void;
  errorText?: string;
}

/** The console's "KMS key selection" container of a create form. */
export function KmsKeySelection({ value, onChange, errorText }: KmsKeySelectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h3"
          description="Your data is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings."
        >
          KMS key selection
        </Header>
      }
    >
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
    </Container>
  );
}
