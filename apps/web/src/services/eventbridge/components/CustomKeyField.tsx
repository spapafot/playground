import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { KmsKeyField } from '../../../components/KmsKeyField';

interface CustomKeyFieldProps {
  /** Empty while the resource uses the key that AWS owns. */
  value: string;
  onChange: (keyArn: string) => void;
}

/** "Customize encryption settings (advanced)": the AWS owned key, or a key of the account. */
export function CustomKeyField({ value, onChange }: CustomKeyFieldProps) {
  const [isCustom, setIsCustom] = useState(value !== '');
  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={isCustom}
        description="Your data is encrypted with a key that AWS owns and manages for you, unless you choose your own."
        onChange={({ detail }) => {
          setIsCustom(detail.checked);
          if (!detail.checked) onChange('');
        }}
      >
        Customize encryption settings (advanced)
      </Checkbox>
      {isCustom && <KmsKeyField value={value} onChange={onChange} />}
    </SpaceBetween>
  );
}
