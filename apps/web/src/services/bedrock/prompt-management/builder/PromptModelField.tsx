import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Popover from '@cloudscape-design/components/popover';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { useModelOptions } from '../../bedrock-queries';
import { hasTextOutput } from '../../catalog/catalog-format';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { useModelName } from '../../components/use-model-name';
import { modelVersion } from '../prompt-format';
import './prompt-builder.css';

/** How the model is called: the name of the inference profile, or on demand. */
function InferenceText({ modelId }: { modelId: string }) {
  const { data } = useModelOptions();
  const profile = data?.inferenceProfiles.find(({ id, arn }) => id === modelId || arn === modelId);
  const idLabel = profile ? 'Inference profile ID' : 'Model ID';
  return (
    <Popover
      header={idLabel}
      dismissAriaLabel="Close"
      content={<CopyableValue label={idLabel} value={modelId} />}
    >
      {profile ? 'Inference profile' : 'On-demand'}
    </Popover>
  );
}

interface PromptModelFieldProps {
  /** Empty until a model is chosen. */
  modelId: string;
  /** A prompt can run on an agent instead, until a model is chosen. */
  agentArn: string | null;
  onChange: (modelId: string) => void;
  onRemove: () => void;
}

/** "Generative AI resource": "Select model", then the chosen model in a card. */
export function PromptModelField({ modelId, agentArn, onChange, onRemove }: PromptModelFieldProps) {
  const modelName = useModelName();
  const [isSelecting, setIsSelecting] = useState(false);
  const version = modelVersion(modelId);
  return (
    <FormField label="Generative AI resource">
      {modelId ? (
        <div className="prompt-builder__model" role="group" aria-label="Model">
          <div>
            <div className="prompt-builder__model-name">
              <Box variant="h4">{modelName(modelId)}</Box>
              <Button
                variant="icon"
                iconName="edit"
                formAction="none"
                ariaLabel="Change model"
                onClick={() => setIsSelecting(true)}
              />
            </div>
            {version && (
              <Box color="text-body-secondary">
                <i>{version}</i>
              </Box>
            )}
            <InferenceText modelId={modelId} />
          </div>
          <Button
            variant="icon"
            iconName="close"
            formAction="none"
            ariaLabel="Remove model"
            onClick={onRemove}
          />
        </div>
      ) : (
        <div>
          {agentArn && <Box padding={{ bottom: 'xs' }}>{agentArn}</Box>}
          <Button formAction="none" onClick={() => setIsSelecting(true)}>
            Select model
          </Button>
        </div>
      )}
      {isSelecting && (
        <ModelSelectorModal
          visible
          filterModel={hasTextOutput}
          onDismiss={() => setIsSelecting(false)}
          onApply={({ invocationId }) => {
            onChange(invocationId);
            setIsSelecting(false);
          }}
        />
      )}
    </FormField>
  );
}
