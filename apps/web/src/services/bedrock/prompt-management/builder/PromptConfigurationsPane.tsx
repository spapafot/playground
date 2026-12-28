import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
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
  const [isCachingOpen, setIsCachingOpen] = useState(caching !== 'NONE');
  const hasResource = modelId !== '' || agentArn !== null;
  const { tools, toolChoice } = values.toolConfiguration;

  function changeStopSequence(index: number, sequence: string): void {
    onChange({
      stopSequences: stopSequences.map((current, position) =>
        position === index ? sequence : current,
      ),
    });
  }

  return (
    <>
      <SpaceBetween size="l">
        <Box variant="h2">
          Configurations - <i>Optional</i> <InfoLink topic="Prompt configurations" />
        </Box>
        <FormField label="Generative AI resource">
          <SpaceBetween size="xs">
            {hasResource && (
              <div>
                <Box>{modelId ? modelName(modelId) : agentArn}</Box>
                <Box fontSize="body-s" color="text-body-secondary">
                  {modelId}
                </Box>
              </div>
            )}
            <Button formAction="none" onClick={() => setIsSelecting(true)}>
              {modelId ? 'Change model' : 'Select model'}
            </Button>
          </SpaceBetween>
        </FormField>
        <SpaceBetween size="m">
          <Box fontWeight="bold">Inference parameters</Box>
          {hasResource ? (
            <SpaceBetween size="m">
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
                      stopSequences: stopSequences.filter(
                        (_item, index) => index !== detail.itemIndex,
                      ),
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
            </SpaceBetween>
          ) : (
            <Box color="text-body-secondary">
              Select model above to view inference configurations
            </Box>
          )}
        </SpaceBetween>
        <ExpandableSection headerText="Tools" defaultExpanded={tools.length > 0}>
          <SpaceBetween size="xs">
            <Box color="text-body-secondary">
              Functions of your application that the model can ask for.
            </Box>
            <Box>{tools.map((tool) => tool.name).join(', ') || 'No tools'}</Box>
            {tools.length > 0 && <Box>Tool choice: {toolChoiceLabel(toolChoice)}</Box>}
            <Button formAction="none" onClick={() => setIsConfiguringTools(true)}>
              Configure tools
            </Button>
          </SpaceBetween>
        </ExpandableSection>
        <ExpandableSection
          headerText="Caching"
          expanded={isCachingOpen || errors?.caching !== undefined}
          onChange={({ detail }) => setIsCachingOpen(detail.expanded)}
        >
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
        </ExpandableSection>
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
    </>
  );
}
