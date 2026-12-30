import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { MAX_RECORD_SIZE_KIB, MIN_RECORD_SIZE_KIB } from './stream-rules';
import './number-field.css';

export const MAX_RECORD_SIZE_DESCRIPTION = `You can configure the maximum record size for data ingestion into your stream. The size cannot exceed ${MAX_RECORD_SIZE_KIB} KiB per record.`;

interface MaxRecordSizeFieldProps {
  value: string;
  errorText?: string;
  onChange: (value: string) => void;
}

export function MaxRecordSizeField({ value, errorText, onChange }: MaxRecordSizeFieldProps) {
  return (
    <SpaceBetween size="m">
      <FormField
        label="Maximum record size"
        constraintText={`Value must be between ${MIN_RECORD_SIZE_KIB}-${MAX_RECORD_SIZE_KIB}`}
        errorText={errorText}
      >
        <SpaceBetween direction="horizontal" size="s" alignItems="center">
          <div className="kinesis-number-field">
            <Input
              type="number"
              inputMode="numeric"
              value={value}
              placeholder="Enter maximum record size"
              ariaRequired
              onChange={({ detail }) => onChange(detail.value)}
            />
          </div>
          <Box>KiB</Box>
        </SpaceBetween>
      </FormField>
      <Alert type="warning">
        This setting only adjusts the maximum record size for this Kinesis data stream. Before
        increasing this limit, verify that all downstream applications can handle larger records.
      </Alert>
    </SpaceBetween>
  );
}
