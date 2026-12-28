import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { HUNDREDTHS, SliderNumberField } from '../../components/SliderNumberField';
import { StopSequencesField } from '../../components/StopSequencesField';
import {
  DEFAULT_INFERENCE,
  type ModelStepDraft,
  type ModelStepErrors,
} from './test-configurations';
import type { SectionId, Sections } from './use-sections';

const MAX_STOP_SEQUENCES = 4;
/** Where the slider ends; the field takes more. */
const MAX_SLIDER_TOKENS = 10_000;
const PROMPT_ROWS = 6;

interface ModelStepSectionsProps {
  name: 'Generation' | 'Orchestration';
  /** The Info links, which name the topic of the help panel. */
  promptInfo: ReactNode;
  parametersInfo: ReactNode;
  promptDescription: string;
  parametersDescription: string;
  /** What a prompt of your own has to contain. */
  promptConstraint: string;
  promptSection: SectionId;
  parametersSection: SectionId;
  sections: Sections;
  value: ModelStepDraft;
  errors: ModelStepErrors;
  onChange: (value: ModelStepDraft) => void;
}

/** The prompt and the inference parameters of one model call: "Generation" or "Orchestration". */
export function ModelStepSections({
  name,
  promptInfo,
  parametersInfo,
  promptDescription,
  parametersDescription,
  promptConstraint,
  promptSection,
  parametersSection,
  sections,
  value,
  errors,
  onChange,
}: ModelStepSectionsProps) {
  const { promptTemplate } = value;

  function change(changes: Partial<ModelStepDraft>): void {
    onChange({ ...value, ...changes });
  }

  return (
    <SpaceBetween size="s">
      <Box variant="h3">{name}</Box>
      <Container>
        <SpaceBetween size="m">
          <ExpandableSection
            headerText={`${name} prompt`}
            headerSecondaryContent={promptInfo}
            headerDescription={promptDescription}
            headerActions={
              promptTemplate === null ? (
                <Button
                  ariaLabel={`Edit ${name.toLowerCase()} prompt`}
                  onClick={() => {
                    sections.setOpen(promptSection, true);
                    change({ promptTemplate: '' });
                  }}
                >
                  Edit
                </Button>
              ) : (
                <Button
                  ariaLabel={`Reset ${name.toLowerCase()} prompt`}
                  onClick={() => change({ promptTemplate: null })}
                >
                  Reset
                </Button>
              )
            }
            expanded={sections.isOpen(promptSection)}
            onChange={({ detail }) => sections.setOpen(promptSection, detail.expanded)}
          >
            {promptTemplate === null ? (
              <SpaceBetween size="xxs">
                <Box>Prompt type: Prefilled (optimized)</Box>
                <Box color="text-body-secondary">Bedrock uses its own prompt for the model.</Box>
              </SpaceBetween>
            ) : (
              <SpaceBetween size="xxs">
                <Box>Prompt type: Custom</Box>
                <FormField
                  stretch
                  constraintText={promptConstraint}
                  errorText={errors.promptTemplate}
                >
                  <Textarea
                    value={promptTemplate}
                    rows={PROMPT_ROWS}
                    ariaLabel={`${name} prompt`}
                    onChange={({ detail }) => change({ promptTemplate: detail.value })}
                  />
                </FormField>
              </SpaceBetween>
            )}
          </ExpandableSection>
          <ExpandableSection
            headerText={`${name} inference parameters`}
            headerSecondaryContent={parametersInfo}
            headerDescription={parametersDescription}
            headerActions={
              <Button
                ariaLabel={`Reset ${name.toLowerCase()} inference parameters`}
                onClick={() => change(DEFAULT_INFERENCE)}
              >
                Reset
              </Button>
            }
            expanded={sections.isOpen(parametersSection)}
            onChange={({ detail }) => sections.setOpen(parametersSection, detail.expanded)}
          >
            <SpaceBetween size="m">
              <Box variant="h4">Length</Box>
              <SliderNumberField
                label="Maximum output tokens"
                value={value.maxTokens}
                min={1}
                max={MAX_SLIDER_TOKENS}
                stepsPerUnit={1}
                errorText={errors.maxTokens}
                onChange={(maxTokens) => change({ maxTokens })}
              />
              <StopSequencesField
                value={value.stopSequences}
                max={MAX_STOP_SEQUENCES}
                onChange={(stopSequences) => change({ stopSequences })}
              />
              <Box variant="h4">Randomness and diversity</Box>
              <SliderNumberField
                label="Temperature"
                value={value.temperature}
                min={0}
                max={1}
                stepsPerUnit={HUNDREDTHS}
                errorText={errors.temperature}
                onChange={(temperature) => change({ temperature })}
              />
              <SliderNumberField
                label="Top P"
                value={value.topP}
                min={0}
                max={1}
                stepsPerUnit={HUNDREDTHS}
                errorText={errors.topP}
                onChange={(topP) => change({ topP })}
              />
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
