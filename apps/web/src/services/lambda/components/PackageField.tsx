import FileUpload, { type FileUploadProps } from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';

import { S3LocationField } from '../../../components/S3LocationField';
import type { PackageDraft } from './package-source';

const UPLOAD_STRINGS: FileUploadProps.I18nStrings = {
  uploadButtonText: () => 'Choose file',
  dropzoneText: () => 'Drop a file to upload',
  removeFileAriaLabel: (_fileIndex, fileName) => `Remove file ${fileName}`,
  limitShowFewer: 'Show fewer files',
  limitShowMore: 'Show more files',
  errorIconAriaLabel: 'Error',
  warningIconAriaLabel: 'Warning',
};

interface PackageFieldProps {
  value: PackageDraft;
  onChange: (value: PackageDraft) => void;
  errorText?: string;
}

/** The .zip file itself, or its place in Amazon S3, by the draft's origin. */
export function PackageField({ value, onChange, errorText }: PackageFieldProps) {
  if (value.origin === 's3') {
    return (
      <FormField
        label="Amazon S3 link URL"
        description="The S3 URI of a .zip file."
        errorText={errorText}
        stretch
      >
        <S3LocationField
          serviceId="lambda"
          value={value.s3Uri}
          onChange={(s3Uri) => onChange({ ...value, s3Uri })}
          ariaLabel="Amazon S3 link URL"
          placeholder="s3://bucket/code.zip"
          invalid={errorText !== undefined}
        />
      </FormField>
    );
  }
  return (
    <FormField
      label=".zip file"
      constraintText="For files larger than 10 MB, consider uploading using Amazon S3."
      errorText={errorText}
    >
      <FileUpload
        value={value.file ? [value.file] : []}
        accept=".zip"
        showFileSize
        i18nStrings={UPLOAD_STRINGS}
        onChange={({ detail }) => onChange({ ...value, file: detail.value[0] ?? null })}
      />
    </FormField>
  );
}
