import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { BucketBrowser } from '../../../../components/S3LocationField';
import { fileUploadStrings } from '../../../bedrock/components/file-upload-strings';
import { s3Paths } from '../../../s3/s3-paths';
import { AGENTCORE_SERVICE_ID } from '../../agentcore-api';
import './agent-form.css';
import { type AgentSourceErrors, type AgentSourceValues, parseFolderUri } from './agent-source';
import { SourceActions } from './SourceActions';

interface UploadFieldsProps {
  values: AgentSourceValues;
  errors: AgentSourceErrors | null;
  onChange: (changes: Partial<AgentSourceValues>) => void;
}

/** "Upload to S3": the folder and the file that the save puts in it. */
export function UploadFields({ values, errors, onChange }: UploadFieldsProps) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  const { uploadFile, uploadFolder } = values;
  const folder = parseFolderUri(uploadFolder);
  return (
    <SpaceBetween size="l">
      <FormField label="Destination folder" errorText={errors?.uploadFolder}>
        <div className="agent-source-row">
          <div className="agent-source-row__input">
            <Input
              type="search"
              value={uploadFolder}
              placeholder="s3://bucket/"
              invalid={Boolean(errors?.uploadFolder)}
              onChange={({ detail }) => onChange({ uploadFolder: detail.value })}
            />
          </div>
          <SourceActions
            viewLabel="View the folder in S3"
            viewHref={folder ? s3Paths.folder(folder.bucket, folder.key) : undefined}
            browseText="Browse S3"
            onBrowse={() => setIsBrowsing(true)}
          />
        </div>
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
      {isBrowsing && (
        <BucketBrowser
          serviceId={AGENTCORE_SERVICE_ID}
          onDismiss={() => setIsBrowsing(false)}
          onChoose={(uri) => {
            onChange({ uploadFolder: uri });
            setIsBrowsing(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}
