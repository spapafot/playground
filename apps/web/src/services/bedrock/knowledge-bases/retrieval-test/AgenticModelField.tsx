import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import { hasTextOutput } from '../../catalog/catalog-format';
import { formatModelSelection, type ModelSelection } from '../../components/model-selection';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import './test-chat.css';

interface AgenticModelFieldProps {
  /** Null for the model that Bedrock manages. */
  value: ModelSelection | null;
  /** Whether the model also writes the answer. */
  generatesAnswer: boolean;
  onChange: (model: ModelSelection) => void;
}

/** The model of agentic retrieval. It always has one, so it is changed and not selected. */
export function AgenticModelField({ value, generatesAnswer, onChange }: AgenticModelFieldProps) {
  const [isChoosing, setIsChoosing] = useState(false);
  return (
    <FormField
      label="Model"
      description={`Choose a model for query planning${generatesAnswer ? ' and response generation' : ''}. The default selection is a Managed model.`}
    >
      <div className="kb-model-card">
        <Box variant="h4">{value ? formatModelSelection(value) : 'Managed model'}</Box>
        <Button
          variant="icon"
          iconName="edit"
          ariaLabel="Change the model"
          onClick={() => setIsChoosing(true)}
        />
      </div>
      {isChoosing && (
        <ModelSelectorModal
          visible
          filterModel={hasTextOutput}
          onDismiss={() => setIsChoosing(false)}
          onApply={(model) => {
            onChange(model);
            setIsChoosing(false);
          }}
        />
      )}
    </FormField>
  );
}
