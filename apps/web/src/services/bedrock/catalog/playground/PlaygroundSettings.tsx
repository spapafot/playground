import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { formatModelSelection, type ModelSelection } from '../../components/model-selection';
import { HUNDREDTHS, SliderNumberField } from '../../components/SliderNumberField';
import { StopSequencesField } from '../../components/StopSequencesField';
import {
  PROBABILITY_MAX,
  PROBABILITY_MIN,
  type PlaygroundSettingsErrors,
  type PlaygroundSettingsForm,
} from './playground-settings';

const SYSTEM_PROMPT_ROWS = 4;
const PROBABILITY_RANGE = {
  min: PROBABILITY_MIN,
  max: PROBABILITY_MAX,
  stepsPerUnit: HUNDREDTHS,
};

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
  function update(changes: Partial<PlaygroundSettingsForm>): void {
    onChange({ ...form, ...changes });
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
          <SliderNumberField
            {...PROBABILITY_RANGE}
            label="Temperature"
            description="Lower values make the response more predictable."
            value={form.temperature}
            errorText={errors.temperature}
            onChange={(temperature) => update({ temperature })}
          />
          <SliderNumberField
            {...PROBABILITY_RANGE}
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
          <StopSequencesField
            value={form.stopSequences}
            onChange={(stopSequences) => update({ stopSequences })}
          />
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}
