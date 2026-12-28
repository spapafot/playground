import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { SubSection } from '../components/SubSection';
import './evaluations.css';
import { formatOtherSettings, LEVEL_LABELS } from './evaluations-format';
import type { Evaluator, EvaluatorLevel } from './evaluations-types';
import {
  DEFAULT_TIMEOUT,
  type EvaluatorFormErrors,
  type EvaluatorFormValues,
  type EvaluatorKind,
  hasEvaluatorErrors,
  KIND_LABELS,
  MAX_INSTRUCTIONS_LENGTH,
  NAME_CONSTRAINT,
  placeholdersOf,
} from './evaluator-form';
import { JudgeConfigurations } from './JudgeConfigurations';
import { ScaleFields } from './ScaleFields';

const INSTRUCTION_ROWS = 20;
const DESCRIPTION_ROWS = 6;

const LEVEL_DESCRIPTIONS: Record<EvaluatorLevel, string> = {
  SESSION: 'Evaluates the entire conversation session',
  TRACE: 'Evaluates each individual trace',
  TOOL_CALL: 'Evaluates every tool call',
};

interface FieldsProps {
  values: EvaluatorFormValues;
  /** Null until the first submit. */
  errors: EvaluatorFormErrors | null;
  onChange: (changes: Partial<EvaluatorFormValues>) => void;
}

interface EvaluatorFormFieldsProps extends FieldsProps {
  /** Set to edit: the name and the type of an evaluator are fixed. */
  stored?: Evaluator;
}

function StaysAsItIs({ children }: { children: string }) {
  return (
    <Box color="text-body-secondary">
      Playground has no fields for {children}. It stays as it is.
    </Box>
  );
}

function LevelField({ values, onChange }: FieldsProps) {
  return (
    <FormField label="Evaluation level">
      <RadioGroup
        ariaLabel="Evaluation level"
        value={values.level}
        onChange={({ detail }) => onChange({ level: detail.value as EvaluatorLevel })}
        items={(Object.keys(LEVEL_LABELS) as EvaluatorLevel[]).map((level) => ({
          value: level,
          label: LEVEL_LABELS[level],
          description: LEVEL_DESCRIPTIONS[level],
        }))}
      />
    </FormField>
  );
}

function JudgeFields({ stored, ...props }: EvaluatorFormFieldsProps) {
  const { values, errors, onChange } = props;
  const judge = stored?.judge;
  const otherSettings = judge?.otherSettings ?? [];
  const { length } = values.instructions;
  return (
    <SpaceBetween size="l">
      <Container>
        <div className="evaluator-judge">
          <FormField
            label="Instruction"
            description="Write a tailored prompt to provide instructions to the model judge for this evaluator."
            constraintText={`${length}/${MAX_INSTRUCTIONS_LENGTH} characters. Use at least one of ${placeholdersOf(values.level).join(', ')}.`}
            errorText={errors?.instructions}
            stretch
          >
            <Textarea
              value={values.instructions}
              rows={INSTRUCTION_ROWS}
              onChange={({ detail }) => onChange({ instructions: detail.value })}
            />
          </FormField>
          <div className="evaluator-judge__configurations">
            <SpaceBetween size="m">
              {judge?.modelId === null ? (
                <StaysAsItIs>the model of this evaluator</StaysAsItIs>
              ) : (
                <JudgeConfigurations {...props} />
              )}
              {otherSettings.length > 0 && (
                <Box color="text-body-secondary">
                  The model also has settings that this form does not show:{' '}
                  {formatOtherSettings(otherSettings)}. They stay as they are.
                </Box>
              )}
            </SpaceBetween>
          </div>
        </div>
      </Container>
      <LevelField {...props} />
      {judge?.ratingScale === null ? (
        <StaysAsItIs>the rating scale of this evaluator</StaysAsItIs>
      ) : (
        <ScaleFields {...props} />
      )}
    </SpaceBetween>
  );
}

function TimeoutField({ values, errors, onChange }: FieldsProps) {
  // An emptied field stays until the box is cleared
  const [isChosen, setIsChosen] = useState(false);
  const hasTimeout = isChosen || values.timeout !== '';
  return (
    <FormField
      label="Lambda runtime timeout"
      description="Maximum time to wait for your Lambda function to complete."
    >
      <SpaceBetween size="xs">
        <Checkbox
          checked={hasTimeout}
          description="Maximum time to wait for your Lambda function to complete. If the function doesn't respond within this time, the evaluation will fail."
          onChange={({ detail }) => {
            setIsChosen(detail.checked);
            onChange({ timeout: detail.checked ? DEFAULT_TIMEOUT : '' });
          }}
        >
          Enable Lambda runtime timeout
        </Checkbox>
        {hasTimeout && (
          <FormField constraintText="In seconds, from 1 to 300." errorText={errors?.timeout}>
            <Input
              value={values.timeout}
              ariaLabel="Lambda runtime timeout in seconds"
              inputMode="numeric"
              onChange={({ detail }) => onChange({ timeout: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </FormField>
  );
}

function LambdaFields(props: FieldsProps) {
  const { values, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <LambdaFunctionField
        label="Lambda ARN"
        value={values.functionArn}
        onChange={(functionArn) => onChange({ functionArn })}
        description="Select the location of the Lambda function defining the schema for this evaluator"
        placeholder="arn:aws:lambda:region:account:function:function-name"
        errorText={errors?.functionArn}
      />
      <TimeoutField {...props} />
      <LevelField {...props} />
    </SpaceBetween>
  );
}

function KindField({ kind, onChange }: { kind: EvaluatorKind; onChange: FieldsProps['onChange'] }) {
  return (
    <FormField
      label="Custom evaluator definition"
      description="Select how to define this custom evaluator"
    >
      <Tiles
        columns={2}
        value={kind}
        onChange={({ detail }) => onChange({ kind: detail.value as EvaluatorKind })}
        items={[
          {
            value: 'JUDGE',
            label: KIND_LABELS.JUDGE,
            description: 'Specify the custom prompt.',
          },
          {
            value: 'LAMBDA',
            label: KIND_LABELS.LAMBDA,
            description: 'Define this custom evaluator using a Lambda resource.',
          },
        ]}
      />
    </FormField>
  );
}

function DetailsSection({ values, errors, onChange, stored }: EvaluatorFormFieldsProps) {
  return (
    <CollapsibleSection
      header="Custom evaluator details"
      hasError={Boolean(errors?.name ?? errors?.description)}
    >
      <SpaceBetween size="l">
        {!stored && (
          <FormField
            label="Evaluator name"
            constraintText={NAME_CONSTRAINT}
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              placeholder="Enter evaluator name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
        )}
        {!stored && <KindField kind={values.kind} onChange={onChange} />}
        <SubSection
          header="Additional configurations"
          isOptional
          hasError={Boolean(errors?.description)}
        >
          <FormField
            label="Description"
            constraintText="Maximum 200 characters."
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              rows={DESCRIPTION_ROWS}
              placeholder="Enter description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SubSection>
      </SpaceBetween>
    </CollapsibleSection>
  );
}

export function EvaluatorFormFields(props: EvaluatorFormFieldsProps) {
  const { values, errors, stored } = props;
  const hasOwnForm = !stored || stored.judge !== null || stored.lambda !== null;
  const definitionErrors = { ...errors, name: undefined, description: undefined };
  return (
    <SpaceBetween size="l">
      <DetailsSection {...props} />
      <CollapsibleSection
        header="Custom evaluator definition"
        hasError={hasEvaluatorErrors(definitionErrors)}
      >
        {!hasOwnForm && (
          <SpaceBetween size="l">
            <LevelField {...props} />
            <StaysAsItIs>the configuration of this evaluator</StaysAsItIs>
          </SpaceBetween>
        )}
        {hasOwnForm && values.kind === 'JUDGE' && <JudgeFields {...props} />}
        {hasOwnForm && values.kind === 'LAMBDA' && <LambdaFields {...props} />}
      </CollapsibleSection>
    </SpaceBetween>
  );
}
