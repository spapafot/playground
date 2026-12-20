import Box from '@cloudscape-design/components/box';
import FileInput from '@cloudscape-design/components/file-input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';

const EDITOR_HEIGHT_PX = 360;

interface DefinitionFieldProps {
  value: string;
  onChange: (definition: string) => void;
  ariaLabel: string;
  /** File types the file chooser offers. */
  accept: string;
  fileButtonText: string;
  errorText?: string;
  /** JSON definitions get the editor's syntax check; YAML ones are edited as text. */
  isJsonOnly: boolean;
  readOnly?: boolean;
}

/** A definition file chooser above a code editor, as on the console's import pages. */
export function DefinitionField({
  value,
  onChange,
  ariaLabel,
  accept,
  fileButtonText,
  errorText,
  isJsonOnly,
  readOnly = false,
}: DefinitionFieldProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string>();

  async function readFile(file: File): Promise<void> {
    try {
      onChange(await file.text());
      setFileError(undefined);
    } catch {
      setFileError(`The file ${file.name} could not be read.`);
    }
  }

  return (
    <SpaceBetween size="s">
      {!readOnly && (
        <SpaceBetween size="s">
          <Box textAlign="center">
            <FileInput
              value={files}
              accept={accept}
              onChange={({ detail }) => {
                setFiles(detail.value);
                const [file] = detail.value;
                if (file) void readFile(file);
              }}
            >
              {fileButtonText}
            </FileInput>
            {fileError && <Box color="text-status-error">{fileError}</Box>}
          </Box>
          <Box textAlign="center">Write or paste your code in the editor</Box>
        </SpaceBetween>
      )}
      <JsonEditor
        value={value}
        ariaLabel={ariaLabel}
        height={EDITOR_HEIGHT_PX}
        language={isJsonOnly ? 'json' : 'text'}
        readOnly={readOnly}
        errorText={errorText}
        onChange={onChange}
      />
    </SpaceBetween>
  );
}
