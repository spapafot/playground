import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';

import { InfoLink } from '../../../components/InfoLink';

export const SSE_C_NAME = 'Server-Side Encryption with Customer-Provided Keys (SSE-C)';

interface BlockedEncryptionFieldProps {
  isSseCBlocked: boolean;
  onChange: (isSseCBlocked: boolean) => void;
}

/** Whether the bucket refuses uploads that bring their own encryption key. */
export function BlockedEncryptionField({ isSseCBlocked, onChange }: BlockedEncryptionFieldProps) {
  return (
    <FormField
      label="Blocked encryption types"
      info={<InfoLink topic="Blocked encryption types" />}
      description="Uploads that use a blocked encryption type are refused."
    >
      <Checkbox checked={isSseCBlocked} onChange={({ detail }) => onChange(detail.checked)}>
        {SSE_C_NAME}
      </Checkbox>
    </FormField>
  );
}
