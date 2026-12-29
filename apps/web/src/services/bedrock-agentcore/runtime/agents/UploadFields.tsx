import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { fileUploadStrings } from '../../../bedrock/components/file-upload-strings';
import { S3FolderInput } from '../../components/S3FolderInput';
import type { AgentSourceErrors, AgentSourceValues } from './agent-source';

interface UploadFieldsProps {
  values: AgentSourceValues;
  errors: AgentSourceErrors | null;
  onChange: (changes: Partial<AgentSourceValues>) => void;
}

/** "Upload to S3": the folder and the file that the save puts in it. */
export function UploadFields({ values, errors, onChange }: UploadFieldsProps) {
  const { uploadFile, uploadFolder } = values;
  return (
    <SpaceBetween size="l">
      <FormField label="Destination folder" errorText={errors?.uploadFolder}>
        <S3FolderInput
          value={uploadFolder}
          invalid={Boolean(errors?.uploadFolder)}
          onChange={(folder) => onChange({ uploadFolder: folder })}
        />
      </FormField>
      <FormField
        label="Upload agent file to destination folder"
        description="Choose a zip file containing your agent code. It is uploaded when you save, to a new folder with the name of the agent."
        constraintText="File size must not exceed 250MB."
        errorText={errors?.uploadFile}
      >
        <FileUpload
          value={uploadFile ? [uploadFile] : []}
          accept=".zip"
          showFileSize
          i18nStrings={fileUploadStrings('Choose file')}
          onChange={({ detail }) => onChange({ uploadFile: detail.value[0] ?? null })}
        />
      </FormField>
    </SpaceBetween>
  );
}
