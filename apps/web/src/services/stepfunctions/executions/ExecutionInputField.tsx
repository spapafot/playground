import Button from '@cloudscape-design/components/button';
import FileInput from '@cloudscape-design/components/file-input';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import { downloadTextFile } from '../../../utils/download-text-file';
import { indentJson } from '../../../utils/json';

const EDITOR_HEIGHT_PX = 200;
const JSON_MIME_TYPE = 'application/json';

interface ExecutionInputFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Names the exported file. */
  fileName: string;
  errorText?: string;
}

/** The input of a new execution, with the console's buttons above the editor. */
export function ExecutionInputField({
  value,
  onChange,
  fileName,
  errorText,
}: ExecutionInputFieldProps) {
  return (
    <SpaceBetween size="s">
      <FormField
        label={
          <>
            Input - <i>optional</i>
          </>
        }
        description="Enter input values for this execution in JSON format"
        stretch
      >
        <SpaceBetween direction="horizontal" size="s">
          <Button formAction="none" onClick={() => onChange(indentJson(value))}>
            Format JSON
          </Button>
          <Button
            formAction="none"
            onClick={() => downloadTextFile(fileName, value, JSON_MIME_TYPE)}
          >
            Export
          </Button>
          <FileInput
            value={[]}
            accept=".json,application/json"
            onChange={({ detail }) => {
              const [file] = detail.value;
              if (file) void file.text().then(onChange);
            }}
          >
            Import
          </FileInput>
        </SpaceBetween>
      </FormField>
      <JsonEditor
        ariaLabel="Input"
        value={value}
        height={EDITOR_HEIGHT_PX}
        errorText={errorText}
        onChange={onChange}
      />
    </SpaceBetween>
  );
}
