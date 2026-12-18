import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';

interface CustomKeyFieldProps {
  /** Whether "Customize encryption settings" is ticked; the key may still be empty. */
  usesCustomKey: boolean;
  /** Empty while the resource uses the key that AWS owns. */
  value: string;
  errorText?: string;
  onUsesCustomKeyChange: (usesCustomKey: boolean) => void;
  onChange: (keyArn: string) => void;
}

/** "Customize encryption settings (advanced)": the AWS owned key, or a key of the account. */
export function CustomKeyField({
  usesCustomKey,
  value,
  errorText,
  onUsesCustomKeyChange,
  onChange,
}: CustomKeyFieldProps) {
  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={usesCustomKey}
        description="Your data is encrypted with a key that AWS owns and manages for you, unless you choose your own."
        onChange={({ detail }) => {
          onUsesCustomKeyChange(detail.checked);
          if (!detail.checked) onChange('');
        }}
      >
        Customize encryption settings (advanced)
      </Checkbox>
      {usesCustomKey && <KmsKeyField value={value} errorText={errorText} onChange={onChange} />}
    </SpaceBetween>
  );
}
