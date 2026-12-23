import Checkbox from '@cloudscape-design/components/checkbox';
import FileInput from '@cloudscape-design/components/file-input';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { UserDataDraft } from './user-data';

const USER_DATA_ROWS = 6;

interface UserDataFieldProps {
  value: UserDataDraft;
  onChange: (changes: Partial<UserDataDraft>) => void;
  errorText?: string;
}

/** "User data": typed, or read from a file, as text or already in base64. */
export function UserDataField({ value, onChange, errorText }: UserDataFieldProps) {
  const [files, setFiles] = useState<File[]>([]);

  async function chooseFile(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (file) onChange({ userData: await file.text() });
  }

  return (
    <FormField
      label={
        <>
          User data - <i>optional</i>
        </>
      }
      info={<InfoLink topic="User data" />}
      description="Upload a file with your user data or enter it in the field."
      controlId="launch-user-data"
      errorText={errorText}
      stretch
    >
      <SpaceBetween size="xs">
        <FileInput
          value={files}
          ariaLabel="User data file upload button"
          onChange={({ detail }) => void chooseFile(detail.value)}
        >
          Choose file
        </FileInput>
        <Textarea
          controlId="launch-user-data"
          value={value.userData}
          rows={USER_DATA_ROWS}
          spellcheck={false}
          invalid={Boolean(errorText)}
          onChange={({ detail }) => onChange({ userData: detail.value })}
        />
        <Checkbox
          checked={value.userDataEncoded}
          onChange={({ detail }) => onChange({ userDataEncoded: detail.checked })}
        >
          User data has already been base64 encoded
        </Checkbox>
      </SpaceBetween>
    </FormField>
  );
}
