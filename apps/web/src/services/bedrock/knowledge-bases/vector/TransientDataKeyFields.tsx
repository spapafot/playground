import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../../components/KmsKeyField';

const LABEL = 'KMS Key for transient data storage';
const DEFAULT_KEY = 'default';
const OWN_KEY = 'own';

export interface TransientDataKey {
  usesOwnKey: boolean;
  kmsKeyArn: string;
}

interface TransientDataKeyFieldsProps {
  value: TransientDataKey;
  errorText: string | undefined;
  onChange: (changes: Partial<TransientDataKey>) => void;
}

export function TransientDataKeyFields({
  value,
  errorText,
  onChange,
}: TransientDataKeyFieldsProps) {
  return (
    <SpaceBetween size="m">
      <FormField
        label={LABEL}
        description="In the process of converting your data into embeddings, Bedrock encrypts your transient data with a key that AWS owns and manages for you, by default. To choose a different key, customize your encryption settings."
      >
        <RadioGroup
          ariaLabel={LABEL}
          value={value.usesOwnKey ? OWN_KEY : DEFAULT_KEY}
          items={[
            { value: DEFAULT_KEY, label: 'Use default KMS Key' },
            {
              value: OWN_KEY,
              label: 'Customize encryption settings (Advanced)',
              description: 'To choose a different key, customize your encryption settings.',
            },
          ]}
          onChange={({ detail }) => onChange({ usesOwnKey: detail.value === OWN_KEY })}
        />
      </FormField>
      {value.usesOwnKey && (
        <KmsKeyField
          description="Choose a key or enter its ARN."
          value={value.kmsKeyArn}
          errorText={errorText}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}
