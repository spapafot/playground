import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ErrorOpenedSection } from '../../../../components/ErrorOpenedSection';
import { InfoLink } from '../../../../components/InfoLink';
import type { PromptCaching } from '../../catalog/catalog-types';
import {
  HUNDREDTHS,
  MAX_SLIDER_TOKENS,
  SliderNumberField,
} from '../../components/SliderNumberField';
import { StopSequencesField } from '../../components/StopSequencesField';
import { MAX_STOP_SEQUENCES, type PromptFormErrors, type PromptFormValues } from '../prompt-form';
import { CACHING_OPTIONS } from '../prompt-format';
import { AdditionalFieldsModal } from './AdditionalFieldsModal';
import { ConfigureToolsModal } from './ConfigureToolsModal';
import { PromptModelField } from './PromptModelField';

/** Every parameter as the model sets it itself. */
const MODEL_DEFAULTS = { temperature: '', topP: '', maxTokens: '', stopSequences: [] };

interface PromptConfigurationsPaneProps {
  values: PromptFormValues;
  errors: PromptFormErrors | null;
  agentArn: string | null;
  onChange: (changes: Partial<PromptFormValues>) => void;
}

/** The parameters of the chosen model. An empty field takes the default of the model. */
function InferenceParameters({
  values,
  errors,
  onChange,
}: Omit<PromptConfigurationsPaneProps, 'agentArn'>) {
  const [isConfiguringFields, setIsConfiguringFields] = useState(false);
  const hasFields = values.additionalFields.trim() !== '';
  return (
    <SpaceBetween size="s">
      <ErrorOpenedSection
        defaultExpanded
        headerText="Length"
        hasErrors={errors?.maxTokens !== undefined}
      >
        <SpaceBetween size="s">
          <SliderNumberField
            label="Maximum output tokens"
            value={values.maxTokens}
            min={1}
            max={MAX_SLIDER_TOKENS}
            stepsPerUnit={1}
            errorText={errors?.maxTokens}
            onChange={(maxTokens) => onChange({ maxTokens })}
          />
          <StopSequencesField
            value={values.stopSequences}
            max={MAX_STOP_SEQUENCES}
            onChange={(stopSequences) => onChange({ stopSequences })}
          />
        </SpaceBetween>
      </ErrorOpenedSection>
      <ErrorOpenedSection
        defaultExpanded
        headerText="Randomness and diversity"
        hasErrors={(errors?.temperature ?? errors?.topP) !== undefined}
      >
        <SpaceBetween size="s">
          <SliderNumberField
            label="Temperature"
            value={values.temperature}
            min={0}
            max={1}
            stepsPerUnit={HUNDREDTHS}
            errorText={errors?.temperature}
            onChange={(temperature) => onChange({ temperature })}
          />
          <SliderNumberField
            label="Top P"
            value={values.topP}
            min={0}
            max={1}
            stepsPerUnit={HUNDREDTHS}
            errorText={errors?.topP}
            onChange={(topP) => onChange({ topP })}
          />
        </SpaceBetween>
      </ErrorOpenedSection>
      <ExpandableSection headerText="Additional model request fields" defaultExpanded={hasFields}>
        <SpaceBetween size="s">
          <Box fontSize="body-s" color="text-body-secondary">
            Include additional model request fields in JSON schema.
          </Box>
          <Box>
            {hasFields
              ? 'Additional model request fields are configured.'
              : 'No additional model request fields are configured.'}
          </Box>
          <Button iconName="edit" formAction="none" onClick={() => setIsConfiguringFields(true)}>
            Configure
          </Button>
        </SpaceBetween>
      </ExpandableSection>
      {isConfiguringFields && (
        <AdditionalFieldsModal
          value={values.additionalFields}
          onDismiss={() => setIsConfiguringFields(false)}
          onSave={(additionalFields) => {
            onChange({ additionalFields });
            setIsConfiguringFields(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}

/** The "Configurations" pane: the model, the inference parameters, the tools and the caching. */
export function PromptConfigurationsPane({
  values,
  errors,
  agentArn,
  onChange,
}: PromptConfigurationsPaneProps) {
  const [isConfiguringTools, setIsConfiguringTools] = useState(false);
  const { modelId, caching } = values;
  const hasResource = modelId !== '' || agentArn !== null;
  const { tools } = values.toolConfiguration;

  return (
    <>
      <SpaceBetween size="l">
        <Box variant="h2">
          Configurations - <i>Optional</i> <InfoLink topic="Prompt configurations" />
        </Box>
        <PromptModelField
          modelId={modelId}
          agentArn={agentArn}
          onChange={(newModelId) => onChange({ modelId: newModelId })}
          // The fields hide with the model, so they must not keep values that would be saved
          onRemove={() => onChange({ modelId: '', additionalFields: '', ...MODEL_DEFAULTS })}
        />
        <SpaceBetween size="s">
          <div className="prompt-builder__parameters">
            <Box fontWeight="bold">Inference parameters</Box>
            {hasResource && (
              <Button
                variant="inline-link"
                formAction="none"
                ariaLabel="Reset inference parameters"
                onClick={() => onChange(MODEL_DEFAULTS)}
              >
                Reset
              </Button>
            )}
          </div>
          {hasResource ? (
            <InferenceParameters values={values} errors={errors} onChange={onChange} />
          ) : (
            <Box color="text-body-secondary">
              Select model above to view inference configurations
            </Box>
          )}
        </SpaceBetween>
        <ExpandableSection headerText="Tools" defaultExpanded={tools.length > 0}>
          <SpaceBetween size="s">
            <Box fontSize="body-s" color="text-body-secondary">
              Include a JSON schema with information for the model to draw from when generating a
              response.
            </Box>
            <Box>{tools.map((tool) => tool.name).join(', ') || 'No tools are configured.'}</Box>
            <Button formAction="none" onClick={() => setIsConfiguringTools(true)}>
              Configure Tools
            </Button>
          </SpaceBetween>
        </ExpandableSection>
        <ErrorOpenedSection
          headerText="Caching"
          defaultExpanded={caching !== 'NONE'}
          hasErrors={errors?.caching !== undefined}
        >
          <FormField
            description="Reduce costs by caching long and repeated prompt text that is frequently reused in queries."
            errorText={errors?.caching}
          >
            <RadioGroup
              ariaLabel="Caching"
              value={caching}
              items={[...CACHING_OPTIONS]}
              onChange={({ detail }) => onChange({ caching: detail.value as PromptCaching })}
            />
          </FormField>
        </ErrorOpenedSection>
      </SpaceBetween>
      {isConfiguringTools && (
        <ConfigureToolsModal
          toolConfiguration={values.toolConfiguration}
          onDismiss={() => setIsConfiguringTools(false)}
          onSave={(toolConfiguration) => {
            onChange({ toolConfiguration });
            setIsConfiguringTools(false);
          }}
        />
      )}
    </>
  );
}
