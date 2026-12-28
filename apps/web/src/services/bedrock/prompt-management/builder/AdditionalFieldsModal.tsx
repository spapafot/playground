import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import { JsonEditor } from '../../../../components/JsonEditor';
import { parseJsonObject } from '../prompt-form';

const EDITOR_HEIGHT_PX = 240;

interface AdditionalFieldsModalProps {
  value: string;
  onSave: (additionalFields: string) => void;
  onDismiss: () => void;
}

/** "Configure" of the additional model request fields, built without a capture. */
export function AdditionalFieldsModal({ value, onSave, onDismiss }: AdditionalFieldsModalProps) {
  const [text, setText] = useState(value);
  const [isChecked, setIsChecked] = useState(false);
  const isInvalid = parseJsonObject(text) === undefined;

  function save(): void {
    setIsChecked(true);
    if (!isInvalid) onSave(text);
  }

  return (
    <FormModal
      header="Additional model request fields"
      size="large"
      saveLabel="Save"
      saving={false}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box color="text-body-secondary">
          A JSON object with parameters that only this model knows.
        </Box>
        <JsonEditor
          value={text}
          height={EDITOR_HEIGHT_PX}
          ariaLabel="Additional model request fields"
          errorText={isChecked && isInvalid ? 'Enter a JSON object.' : undefined}
          onChange={setText}
        />
      </SpaceBetween>
    </FormModal>
  );
}
