import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { EnabledField } from './EnabledField';

export const ERROR_LOGGING_NOTE =
  'The emulator keeps this setting, but it writes no error logs. Records that could not be processed are in the S3 bucket, below the error output prefix. They are lost when the Lambda function does not exist, or when the role may not write to the bucket.';

interface ErrorLoggingFieldProps {
  value: boolean;
  info?: ReactNode;
  onChange: (isEnabled: boolean) => void;
}

export function ErrorLoggingField({ value, info, onChange }: ErrorLoggingFieldProps) {
  return (
    <SpaceBetween size="s">
      <EnabledField
        label="Amazon CloudWatch error logging"
        info={info}
        description="Choose Enabled if you want Amazon Data Firehose to log record delivery errors to CloudWatch Logs."
        value={value}
        onChange={onChange}
      />
      <Alert type="info">{ERROR_LOGGING_NOTE}</Alert>
    </SpaceBetween>
  );
}
