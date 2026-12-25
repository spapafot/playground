import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { FoundationModel } from '../bedrock-types';
import { formatModelSelection, type ModelSelection } from './model-selection';
import { ModelSelectorModal } from './ModelSelectorModal';

interface ModelSelectFieldProps {
  value: ModelSelection | null;
  onChange: (selection: ModelSelection) => void;
  filterModel?: (model: FoundationModel) => boolean;
  /** False for a model that is trained, not called: see ModelSelectorModal. */
  choosesInference?: boolean;
  disabled?: boolean;
  /** On the button while no model is chosen. */
  selectText?: string;
  /** What the model is for. Set it on a page with more than one of these fields. */
  purpose?: string;
}

/** The chosen model and a "Select model" button that opens the modal; wrap it in a FormField. */
export function ModelSelectField({
  value,
  onChange,
  filterModel,
  choosesInference,
  disabled,
  selectText = 'Select model',
  purpose,
}: ModelSelectFieldProps) {
  const [open, setOpen] = useState(false);
  const buttonText = value ? 'Change' : selectText;
  return (
    <SpaceBetween size="xs">
      {value && <Box>{formatModelSelection(value)}</Box>}
      {/* Inside a form a Cloudscape Button submits it unless told otherwise */}
      <Button
        formAction="none"
        disabled={disabled}
        ariaLabel={purpose ? `${buttonText}: ${purpose}` : undefined}
        onClick={() => setOpen(true)}
      >
        {buttonText}
      </Button>
      {open && (
        <ModelSelectorModal
          visible
          onDismiss={() => setOpen(false)}
          onApply={(selection) => {
            onChange(selection);
            setOpen(false);
          }}
          filterModel={filterModel}
          choosesInference={choosesInference}
        />
      )}
    </SpaceBetween>
  );
}
