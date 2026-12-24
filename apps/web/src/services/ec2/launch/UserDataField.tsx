import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FileInput from '@cloudscape-design/components/file-input';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { readUserDataFile, type UserDataDraft } from './user-data';

const USER_DATA_ROWS = 6;

interface UserDataFieldProps {
  value: UserDataDraft;
  onChange: (changes: Partial<UserDataDraft>) => void;
  errorText?: string;
}

/** "User data": typed, or read from a file, as text or already in base64. */
export function UserDataField({ value, onChange, errorText }: UserDataFieldProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [binaryFileName, setBinaryFileName] = useState<string | null>(null);

  async function chooseFile(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (!file) return;
    const content = await readUserDataFile(file);
    setBinaryFileName(content.userDataEncoded ? file.name : null);
    // A text file can hold base64, so it leaves the checkbox of the user alone
    const keepsCheckbox = !content.userDataEncoded && binaryFileName === null;
    onChange(keepsCheckbox ? { userData: content.userData } : content);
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
        {/* Without a field of its own, the input would take the ID of the text area */}
        <FormField>
          <FileInput
            value={files}
            ariaLabel="User data file upload button"
            onChange={({ detail }) => void chooseFile(detail.value)}
          >
            Choose file
          </FileInput>
        </FormField>
        {binaryFileName && (
          <Box color="text-body-secondary">
            {binaryFileName} is not a text file, so its content is entered in base64.
          </Box>
        )}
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
