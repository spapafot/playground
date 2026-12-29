import Alert from '@cloudscape-design/components/alert';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';

const AWS_MANAGED_KEY = 'aws/ssm';
export const DEFAULT_KEY_ID = `alias/${AWS_MANAGED_KEY}`;
const AWS_MANAGED_KEYS_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/concepts.html#aws-managed-cmk';

interface KeyFieldProps {
  value: string;
  errorText?: string;
  onChange: (keyId: string) => void;
}

export function KeyField({ value, errorText, onChange }: KeyFieldProps) {
  return (
    <SpaceBetween size="l">
      <KmsKeyField
        label="KMS Key ID"
        value={value}
        awsManagedKey={AWS_MANAGED_KEY}
        errorText={errorText}
        onChange={onChange}
      />
      {value === DEFAULT_KEY_ID && (
        <Alert type="info" header="You have selected the default AWS managed key">
          AWS managed keys cannot be shared with other AWS accounts, and all users in this AWS
          account and Region have access to the key. Use a customer managed key for sharing and
          access control.
          <br />
          <Link external variant="primary" href={AWS_MANAGED_KEYS_URL}>
            Learn more
          </Link>
        </Alert>
      )}
    </SpaceBetween>
  );
}
