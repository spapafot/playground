import FormField from '@cloudscape-design/components/form-field';

import { InfoLink } from '../../../components/InfoLink';
import { S3LocationField } from '../components/S3LocationField';

interface DataSourceLocationFieldProps {
  value: string;
  errorText: string | undefined;
  constraintText?: string;
  onChange: (s3Uri: string) => void;
}

/** The "S3 URI" of an Amazon S3 data source. */
export function DataSourceLocationField({
  value,
  errorText,
  constraintText,
  onChange,
}: DataSourceLocationFieldProps) {
  return (
    <FormField
      label="S3 URI"
      info={<InfoLink topic="S3 URI" />}
      description="Enter the S3 bucket location containing your source files. To enhance search relevance and filtering capabilities, you can include metadata by adding a .metadata.json file for each source file."
      constraintText={constraintText}
      errorText={errorText}
    >
      <S3LocationField
        value={value}
        ariaLabel="S3 URI"
        placeholder="s3://bucket-name/prefix/object"
        invalid={errorText !== undefined}
        onChange={onChange}
      />
    </FormField>
  );
}
