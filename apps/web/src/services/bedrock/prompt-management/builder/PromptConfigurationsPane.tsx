import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import type { FoundationModel } from '../../bedrock-types';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { MAX_STOP_SEQUENCES, type PromptFormErrors, type PromptFormValues } from '../prompt-form';
import { useModelName } from '../../components/use-model-name';

const FIELDS_EDITOR_HEIGHT_PX = 120;
const DEFAULT_TEXT = 'Model default';

function hasTextOutput(model: FoundationModel): boolean {
  return model.outputModalities.includes('TEXT');
}

interface NumberFieldProps {
  label: string;
  description: string;
  value: string;
  errorText?: string;
  onChange: (value: string) => void;
}

function NumberField({ label, description, value, errorText, onChange }: NumberFieldProps) {
  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Input
        type="number"
        inputMode="decimal"
        step="any"
        value={value}
        placeholder={DEFAULT_TEXT}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface PromptConfigurationsPaneProps {
  values: PromptFormValues;
  errors: PromptFormErrors | null;
  agentArn: string | null;
  toolNames: readonly string[];
  onChange: (changes: Partial<PromptFormValues>) => void;
}

/** The "Configurations" pane: the model and the inference parameters. */
export function PromptConfigurationsPane({
  values,
  errors,
  agentArn,
  toolNames,
  onChange,
}: PromptConfigurationsPaneProps) {
  const modelName = useModelName();
  const [isSelecting, setIsSelecting] = useState(false);
  const { modelId, stopSequences } = values;

  function changeStopSequence(index: number, sequence: string): void {
    onChange({
      stopSequences: stopSequences.map((current, position) =>
        position === index ? sequence : current,
      ),
    });
  }

  return (
    <Container header={<Header variant="h2">Configurations</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Generative AI resource"
          description={modelId || undefined}
          secondaryControl={
            <Button formAction="none" onClick={() => setIsSelecting(true)}>
              {modelId ? 'Change model' : 'Select model'}
            </Button>
          }
        >
          <Box>{modelId ? modelName(modelId) : (agentArn ?? 'No model selected')}</Box>
        </FormField>
        <Box variant="h3">Inference parameters</Box>
        <NumberField
          label="Temperature"
          description="Lower values make the response more predictable."
          value={values.temperature}
          errorText={errors?.temperature}
          onChange={(temperature) => onChange({ temperature })}
        />
        <NumberField
          label="Top P"
          description="The share of most likely candidates the model considers for the next token."
          value={values.topP}
          errorText={errors?.topP}
          onChange={(topP) => onChange({ topP })}
        />
        <NumberField
          label="Maximum length"
          description="The maximum number of tokens to generate in the response."
          value={values.maxTokens}
          errorText={errors?.maxTokens}
          onChange={(maxTokens) => onChange({ maxTokens })}
        />
        <FormField
          stretch
          label="Stop sequences"
          description="The model stops generating the response when it generates one of these."
        >
          <AttributeEditor
            items={stopSequences}
            addButtonText="Add stop sequence"
            removeButtonText="Remove"
            disableAddButton={stopSequences.length >= MAX_STOP_SEQUENCES}
            additionalInfo={`You can add up to ${MAX_STOP_SEQUENCES} stop sequences.`}
            empty="No stop sequences"
            definition={[
              {
                label: 'Stop sequence',
                control: (sequence, index) => (
                  <Input
                    value={sequence}
                    ariaLabel={`Stop sequence ${index + 1}`}
                    onChange={({ detail }) => changeStopSequence(index, detail.value)}
                  />
                ),
                errorText: (_sequence, index) => errors?.stopSequences[index],
              },
            ]}
            onAddButtonClick={() => onChange({ stopSequences: [...stopSequences, ''] })}
            onRemoveButtonClick={({ detail }) =>
              onChange({
                stopSequences: stopSequences.filter((_item, index) => index !== detail.itemIndex),
              })
            }
          />
        </FormField>
        <FormField
          stretch
          label={
            <>
              Additional model request fields - <i>optional</i>
            </>
          }
          description="A JSON object with parameters that only this model knows."
        >
          <JsonEditor
            value={values.additionalFields}
            height={FIELDS_EDITOR_HEIGHT_PX}
            ariaLabel="Additional model request fields"
            errorText={errors?.additionalFields}
            onChange={(additionalFields) => onChange({ additionalFields })}
          />
        </FormField>
        {toolNames.length > 0 && (
          <FormField label="Tools" description="Playground keeps the tools but cannot change them.">
            <Box>{toolNames.join(', ')}</Box>
          </FormField>
        )}
      </SpaceBetween>
      {isSelecting && (
        <ModelSelectorModal
          visible
          filterModel={hasTextOutput}
          onDismiss={() => setIsSelecting(false)}
          onApply={({ invocationId }) => {
            onChange({ modelId: invocationId });
            setIsSelecting(false);
          }}
        />
      )}
    </Container>
  );
}
