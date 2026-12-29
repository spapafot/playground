import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import { type ReactNode, useState } from 'react';

import './harness-chat.css';
import { InfoLink } from '../../../components/InfoLink';
import { useModelOptions } from '../../bedrock/bedrock-queries';
import { hasTextOutput } from '../../bedrock/catalog/catalog-format';
import { ModelSelectorModal } from '../../bedrock/components/ModelSelectorModal';

interface HarnessModelFieldProps {
  /** Empty for a model of another provider. */
  modelId: string;
  /** What that model is called; empty without one. */
  otherModel: string;
  onChange: (modelId: string) => void;
  description?: ReactNode;
  errorText?: string;
  /** In a pane the card is as wide as the pane. */
  stretch?: boolean;
}

/** The model of a harness or a chat as a card, with the dialog that chooses another one. */
export function HarnessModelField({
  modelId,
  otherModel,
  onChange,
  description,
  errorText,
  stretch,
}: HarnessModelFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { data } = useModelOptions();
  const name =
    data?.models.find((model) => model.modelId === modelId)?.modelName ??
    data?.inferenceProfiles.find(({ id }) => id === modelId)?.name;
  return (
    <FormField
      label="Model"
      info={<InfoLink topic="Model" />}
      description={description}
      errorText={errorText}
      stretch={stretch}
    >
      <div className="agentcore-chat-model">
        <div className="agentcore-chat-model__name">
          {name && (
            <Box fontWeight="bold" fontSize="heading-s">
              {name}
            </Box>
          )}
          <Box>{modelId || otherModel || 'No model'}</Box>
        </div>
        <Button
          formAction="none"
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
