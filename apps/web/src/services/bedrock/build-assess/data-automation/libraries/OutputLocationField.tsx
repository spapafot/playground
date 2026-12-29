import FormField from '@cloudscape-design/components/form-field';

import { S3LocationField } from '../../../components/S3LocationField';

export interface OutputLocationFieldProps {
  value: string;
  errorText?: string;
  onChange: (outputUri: string) => void;
}

/** Every change of a list is an ingestion job, and Bedrock needs a location for its result. */
export function OutputLocationField({ value, errorText, onChange }: OutputLocationFieldProps) {
  return (
    <FormField
      label="S3 URI"
      description="Bedrock changes the list with an ingestion job and writes its result to this location. The emulator checks the bucket but writes no file."
      errorText={errorText}
      stretch
    >
      <S3LocationField
        value={value}
        ariaLabel="S3 URI"
        placeholder="s3://bucket/prefix/"
        invalid={errorText !== undefined}
        onChange={onChange}
      />
    </FormField>
  );
}
