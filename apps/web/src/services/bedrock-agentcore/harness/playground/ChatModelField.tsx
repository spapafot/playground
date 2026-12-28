import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import '../harness-chat.css';
import { InfoLink } from '../../../../components/InfoLink';
import { useModelOptions } from '../../../bedrock/bedrock-queries';
import { hasTextOutput } from '../../../bedrock/catalog/catalog-format';
import { ModelSelectorModal } from '../../../bedrock/components/ModelSelectorModal';
import { formatModel } from '../harness-format';
import type { Harness } from '../harness-types';

interface ChatModelFieldProps {
  harness: Harness;
  /** Empty while the chat uses a model of another provider. */
  modelId: string;
  onChange: (modelId: string) => void;
}

/** The model of the chat as a card, with the dialog that chooses another one. */
export function ChatModelField({ harness, modelId, onChange }: ChatModelFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { data } = useModelOptions();
  const name =
    data?.models.find((model) => model.modelId === modelId)?.modelName ??
    data?.inferenceProfiles.find(({ id }) => id === modelId)?.name;
  const shownId = modelId || (harness.model ? formatModel(harness.model) : 'No model');
  return (
    <FormField label="Model" info={<InfoLink topic="Model" />} stretch>
      <div className="agentcore-chat-model">
        <div className="agentcore-chat-model__name">
          {name && (
            <Box fontWeight="bold" fontSize="heading-s">
              {name}
            </Box>
          )}
          <Box>{shownId}</Box>
        </div>
        <Button
          variant="icon"
          iconName="edit"
          ariaLabel="Change model"
          onClick={() => setIsOpen(true)}
        />
      </div>
      {isOpen && (
        <ModelSelectorModal
          visible
          filterModel={hasTextOutput}
          onDismiss={() => setIsOpen(false)}
          onApply={({ invocationId }) => {
            onChange(invocationId);
            setIsOpen(false);
          }}
        />
      )}
    </FormField>
  );
}
