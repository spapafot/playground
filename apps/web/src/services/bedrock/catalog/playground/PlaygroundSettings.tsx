import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Slider from '@cloudscape-design/components/slider';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState } from 'react';

import { formatModelSelection, type ModelSelection } from '../../components/model-selection';
import {
  PROBABILITY_MAX,
  PROBABILITY_MIN,
  type PlaygroundSettingsErrors,
  type PlaygroundSettingsForm,
  sliderValue,
} from './playground-settings';

/** The sliders move in hundredths of the 0 to 1 range. */
const HUNDREDTHS = 100;
const SYSTEM_PROMPT_ROWS = 4;

interface ProbabilityFieldProps {
  label: string;
  description: string;
  value: string;
  errorText?: string;
  onChange: (value: string) => void;
}

/** A 0 to 1 setting as the console shows it: a slider and the exact value beside it. */
function ProbabilityField({
  label,
  description,
  value,
  errorText,
  onChange,
}: ProbabilityFieldProps) {
  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Grid gridDefinition={[{ colspan: 8 }, { colspan: 4 }]}>
        {/* Whole hundredths: a step of 0.01 makes Cloudscape warn that 0.7 is no multiple */}
        <Slider
          value={Math.round(sliderValue(value) * HUNDREDTHS)}
          min={PROBABILITY_MIN * HUNDREDTHS}
          max={PROBABILITY_MAX * HUNDREDTHS}
          step={1}
          valueFormatter={(hundredths) => String(hundredths / HUNDREDTHS)}
          ariaLabel={`${label} slider`}
          onChange={({ detail }) => onChange(String(detail.value / HUNDREDTHS))}
        />
        <Input
          type="number"
          inputMode="decimal"
          value={value}
          ariaLabel={label}
          invalid={errorText !== undefined}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </Grid>
    </FormField>
  );
}

interface PlaygroundSettingsProps {
  selection: ModelSelection;
  form: PlaygroundSettingsForm;
  errors: PlaygroundSettingsErrors;
  isRunning: boolean;
  onChange: (form: PlaygroundSettingsForm) => void;
  onChangeModel: () => void;
}

/**
 * The playground's Configurations panel, opened from the button left of the model name (built
 * without a capture): the model and its "Change" button, system prompt, Randomness and
 * diversity (Temperature, Top P) and Length (Maximum length, Stop sequences). Top K is left out:
 * Converse has no field for it.
 */
export function PlaygroundSettings({
  selection,
  form,
  errors,
  isRunning,
  onChange,
  onChangeModel,
}: PlaygroundSettingsProps) {
  const [stopSequence, setStopSequence] = useState('');

  function update(changes: Partial<PlaygroundSettingsForm>): void {
    onChange({ ...form, ...changes });
  }

  function addStopSequence(): void {
    if (!stopSequence || form.stopSequences.includes(stopSequence)) return;
    update({ stopSequences: [...form.stopSequences, stopSequence] });
    setStopSequence('');
  }

  return (
    <Container header={<Header variant="h2">Configurations</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Model"
          description={selection.invocationId}
          secondaryControl={
            <Button disabled={isRunning} onClick={onChangeModel}>
              Change
            </Button>
          }
        >
          <Box>{formatModelSelection(selection)}</Box>
        </FormField>
        <FormField
          label="System prompts"
          description="Instructions, a role or a tone that the model follows in every turn of the chat."
        >
          <Textarea
            value={form.systemPrompt}
            rows={SYSTEM_PROMPT_ROWS}
            placeholder="Enter a system prompt"
            onChange={({ detail }) => update({ systemPrompt: detail.value })}
          />
        </FormField>
        <SpaceBetween size="m">
          <Box variant="h3">Randomness and diversity</Box>
          <ProbabilityField
            label="Temperature"
            description="Lower values make the response more predictable."
            value={form.temperature}
            errorText={errors.temperature}
            onChange={(temperature) => update({ temperature })}
          />
          <ProbabilityField
            label="Top P"
            description="The share of most likely candidates the model considers for the next token."
            value={form.topP}
            errorText={errors.topP}
            onChange={(topP) => update({ topP })}
          />
        </SpaceBetween>
        <SpaceBetween size="m">
          <Box variant="h3">Length</Box>
          <FormField
            label="Maximum length"
            description="The maximum number of tokens to generate in the response."
            errorText={errors.maxTokens}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={form.maxTokens}
              invalid={errors.maxTokens !== undefined}
              onChange={({ detail }) => update({ maxTokens: detail.value })}
            />
          </FormField>
          <FormField
            label="Stop sequences"
            description="The model stops generating the response when it generates one of these."
          >
            <SpaceBetween size="xs">
              <Grid gridDefinition={[{ colspan: 8 }, { colspan: 4 }]}>
                <Input
                  value={stopSequence}
                  placeholder="Enter a stop sequence"
                  ariaLabel="Stop sequence"
                  onChange={({ detail }) => setStopSequence(detail.value)}
                  onKeyDown={({ detail }) => {
                    if (detail.key === 'Enter') addStopSequence();
                  }}
                />
                <Button disabled={!stopSequence} onClick={addStopSequence}>
                  Add
                </Button>
              </Grid>
              {form.stopSequences.length > 0 && (
                <TokenGroup
                  items={form.stopSequences.map((sequence) => ({
                    label: sequence,
                    dismissLabel: `Remove ${sequence}`,
                  }))}
                  onDismiss={({ detail }) =>
                    update({
                      stopSequences: form.stopSequences.filter(
                        (_sequence, index) => index !== detail.itemIndex,
                      ),
                    })
                  }
                />
              )}
            </SpaceBetween>
          </FormField>
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}
