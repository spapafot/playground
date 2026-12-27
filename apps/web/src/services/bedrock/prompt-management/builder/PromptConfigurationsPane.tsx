import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { hasTextOutput } from '../../catalog/catalog-format';
import type { PromptCaching } from '../../catalog/catalog-types';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { MAX_STOP_SEQUENCES, type PromptFormErrors, type PromptFormValues } from '../prompt-form';
import { CACHING_OPTIONS, toolChoiceLabel } from '../prompt-format';
import { useModelName } from '../../components/use-model-name';
import { ConfigureToolsModal } from './ConfigureToolsModal';

const FIELDS_EDITOR_HEIGHT_PX = 120;
const DEFAULT_TEXT = 'Model default';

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
  onChange: (changes: Partial<PromptFormValues>) => void;
}

/** The "Configurations" pane: the model, the inference parameters, the tools and the caching. */
export function PromptConfigurationsPane({
  values,
  errors,
  agentArn,
  onChange,
}: PromptConfigurationsPaneProps) {
  const modelName = useModelName();
  const [isSelecting, setIsSelecting] = useState(false);
  const [isConfiguringTools, setIsConfiguringTools] = useState(false);
  const { modelId, stopSequences, caching } = values;
  const { tools, toolChoice } = values.toolConfiguration;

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
        <FormField
          label="Tools"
          description="Functions of your application that the model can ask for."
          constraintText={
            tools.length > 0 ? `Tool choice: ${toolChoiceLabel(toolChoice)}` : undefined
          }
          secondaryControl={
            <Button formAction="none" onClick={() => setIsConfiguringTools(true)}>
              Configure tools
            </Button>
          }
        >
          <Box>{tools.map((tool) => tool.name).join(', ') || 'No tools'}</Box>
        </FormField>
        <FormField
          label="Prompt caching"
          description="Bedrock keeps this part of the prompt for a short time, so that the next request with the same part costs less."
          errorText={errors?.caching}
        >
          <Select
            options={CACHING_OPTIONS}
            selectedOption={CACHING_OPTIONS.find((option) => option.value === caching) ?? null}
            onChange={({ detail }) =>
              onChange({ caching: detail.selectedOption.value as PromptCaching })
            }
          />
        </FormField>
      </SpaceBetween>
      {isConfiguringTools && (
        <ConfigureToolsModal
          toolConfiguration={values.toolConfiguration}
          onDismiss={() => setIsConfiguringTools(false)}
          onApply={(toolConfiguration) => {
            onChange({ toolConfiguration });
            setIsConfiguringTools(false);
          }}
        />
      )}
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
