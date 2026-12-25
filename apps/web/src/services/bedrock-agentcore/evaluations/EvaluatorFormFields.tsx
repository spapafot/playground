import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { ModelField } from '../components/ModelField';
import type { Evaluator, EvaluatorLevel, RatingScaleType } from './evaluations-types';
import { formatOtherSettings, LEVEL_LABELS } from './evaluations-format';
import {
  EMPTY_RATING_LEVEL,
  type EvaluatorFormErrors,
  type EvaluatorFormValues,
  type EvaluatorKind,
  KIND_LABELS,
  NAME_CONSTRAINT,
  placeholdersOf,
  type RatingLevelRow,
} from './evaluator-form';

const INSTRUCTION_ROWS = 10;

const LEVEL_DESCRIPTIONS: Record<EvaluatorLevel, string> = {
  SESSION: 'Judges a whole conversation.',
  TRACE: 'Judges one request and its response.',
  TOOL_CALL: 'Judges one call of a tool.',
};

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

interface FieldsProps {
  values: EvaluatorFormValues;
  /** Null until the first submit. */
  errors: EvaluatorFormErrors | null;
  onChange: (changes: Partial<EvaluatorFormValues>) => void;
}

function RatingScaleFields({ values, errors, onChange }: FieldsProps) {
  const { ratingLevels, scaleType } = values;
  const isNumerical = scaleType === 'NUMERICAL';

  function changeLevel(index: number, changes: Partial<RatingLevelRow>): void {
    onChange({
      ratingLevels: ratingLevels.map((level, levelIndex) =>
        levelIndex === index ? { ...level, ...changes } : level,
      ),
    });
  }

  const valueColumn = {
    label: 'Value',
    control: (level: RatingLevelRow, index: number) => (
      <Input
        value={level.value}
        inputMode="decimal"
        placeholder="0"
        onChange={({ detail }) => changeLevel(index, { value: detail.value })}
      />
    ),
    errorText: (_level: RatingLevelRow, index: number) => errors?.ratingLevels?.[index]?.value,
  };

  return (
    <SpaceBetween size="l">
      <FormField label="Rating scale">
        <RadioGroup
          ariaLabel="Rating scale"
          value={scaleType}
          onChange={({ detail }) => onChange({ scaleType: detail.value as RatingScaleType })}
          items={[
            { value: 'NUMERICAL', label: 'Numerical', description: 'Each level has a value.' },
            { value: 'CATEGORICAL', label: 'Categorical', description: 'Each level is a label.' },
          ]}
        />
      </FormField>
      <FormField label="Rating levels" errorText={errors?.scale} stretch>
        <AttributeEditor
          items={ratingLevels}
          addButtonText="Add level"
          removeButtonText="Remove"
          removeButtonAriaLabel={(level) => `Remove level ${level.label}`.trim()}
          empty="No levels."
          definition={[
            ...(isNumerical ? [valueColumn] : []),
            {
              label: 'Label',
              control: (level, index) => (
                <Input
                  value={level.label}
                  placeholder="Good"
                  onChange={({ detail }) => changeLevel(index, { label: detail.value })}
                />
              ),
              errorText: (_level, index) => errors?.ratingLevels?.[index]?.label,
            },
            {
              label: optionalLabel('Definition'),
              control: (level, index) => (
                <Input
                  value={level.definition}
                  placeholder="When the judge gives this rating"
                  onChange={({ detail }) => changeLevel(index, { definition: detail.value })}
                />
              ),
            },
          ]}
          onAddButtonClick={() => onChange({ ratingLevels: [...ratingLevels, EMPTY_RATING_LEVEL] })}
          onRemoveButtonClick={({ detail }) =>
            onChange({
              ratingLevels: ratingLevels.filter((_level, index) => index !== detail.itemIndex),
            })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

function ModelSettings({ values, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <ModelField
        value={values.modelId}
        onChange={(modelId) => onChange({ modelId })}
        errorText={errors?.modelId}
        description="The model of Amazon Bedrock that gives the ratings."
      />
      <ColumnLayout columns={3}>
        <FormField label={optionalLabel('Maximum tokens')} errorText={errors?.maxTokens}>
          <Input
            value={values.maxTokens}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ maxTokens: detail.value })}
          />
        </FormField>
        <FormField
          label={optionalLabel('Temperature')}
          constraintText="From 0 to 1."
          errorText={errors?.temperature}
        >
          <Input
            value={values.temperature}
            inputMode="decimal"
            onChange={({ detail }) => onChange({ temperature: detail.value })}
          />
        </FormField>
        <FormField
          label={optionalLabel('Top P')}
          constraintText="From 0 to 1."
          errorText={errors?.topP}
        >
          <Input
            value={values.topP}
            inputMode="decimal"
            onChange={({ detail }) => onChange({ topP: detail.value })}
          />
        </FormField>
      </ColumnLayout>
    </SpaceBetween>
  );
}

function StaysAsItIs({ children }: { children: string }) {
  return (
    <Box color="text-body-secondary">
      Playground has no fields for {children}. It stays as it is.
    </Box>
  );
}

function JudgeFields({ stored, ...props }: FieldsProps & { stored?: Evaluator }) {
  const { values, errors, onChange } = props;
  const judge = stored?.judge;
  const otherSettings = judge?.otherSettings ?? [];
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" description="What the model reads before it gives a rating.">
            Judge
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Instructions"
            description="Tell the model what to assess and when to give which rating."
            constraintText={`Use at least one of ${placeholdersOf(values.level).join(', ')}.`}
            errorText={errors?.instructions}
            stretch
          >
            <Textarea
              value={values.instructions}
              rows={INSTRUCTION_ROWS}
              onChange={({ detail }) => onChange({ instructions: detail.value })}
            />
          </FormField>
          {judge?.modelId === null ? (
            <StaysAsItIs>the model of this evaluator</StaysAsItIs>
          ) : (
            <ModelSettings {...props} />
          )}
          {otherSettings.length > 0 && (
            <Box color="text-body-secondary">
              The model also has settings that this form does not show:{' '}
              {formatOtherSettings(otherSettings)}. They stay as they are.
            </Box>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" description="The ratings that the model can choose from.">
            Scale
          </Header>
        }
      >
        {judge?.ratingScale === null ? (
          <StaysAsItIs>the rating scale of this evaluator</StaysAsItIs>
        ) : (
          <RatingScaleFields {...props} />
        )}
      </Container>
    </SpaceBetween>
  );
}

function LambdaFields({ values, errors, onChange }: FieldsProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="Your own code gives the ratings.">
          Lambda function
        </Header>
      }
    >
      <SpaceBetween size="l">
        <LambdaFunctionField
          value={values.functionArn}
          onChange={(functionArn) => onChange({ functionArn })}
          description="Choose a function or enter its ARN."
          placeholder="Enter function ARN"
          errorText={errors?.functionArn}
        />
        <FormField
          label={optionalLabel('Timeout')}
          constraintText="In seconds, from 1 to 300. The default is 60."
          errorText={errors?.timeout}
        >
          <Input
            value={values.timeout}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ timeout: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function KindField({ kind, onChange }: { kind: EvaluatorKind; onChange: FieldsProps['onChange'] }) {
  return (
    <FormField label="Evaluator type">
      <Tiles
        ariaLabel="Evaluator type"
        value={kind}
        onChange={({ detail }) => onChange({ kind: detail.value as EvaluatorKind })}
        items={[
          {
            value: 'JUDGE',
            label: KIND_LABELS.JUDGE,
            description: 'A model rates the agent by your instructions.',
          },
          {
            value: 'LAMBDA',
            label: KIND_LABELS.LAMBDA,
            description: 'A Lambda function rates the agent.',
          },
        ]}
      />
    </FormField>
  );
}

interface EvaluatorFormFieldsProps extends FieldsProps {
  /** Set to edit: the name and the type of an evaluator are fixed. */
  stored?: Evaluator;
}

export function EvaluatorFormFields({ stored, ...props }: EvaluatorFormFieldsProps) {
  const { values, errors, onChange } = props;
  const hasOwnForm = !stored || stored.judge !== null || stored.lambda !== null;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Evaluator details</Header>}>
        <SpaceBetween size="l">
          {!stored && (
            <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={errors?.name}>
              <Input
                value={values.name}
                placeholder="Enter a name"
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <FormField
            label={optionalLabel('Description')}
            constraintText="Up to 200 characters."
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              rows={2}
              placeholder="Enter a description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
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
          {!stored && <KindField kind={values.kind} onChange={onChange} />}
          {!hasOwnForm && <StaysAsItIs>the configuration of this evaluator</StaysAsItIs>}
        </SpaceBetween>
      </Container>
      {hasOwnForm && values.kind === 'JUDGE' && <JudgeFields {...props} stored={stored} />}
      {hasOwnForm && values.kind === 'LAMBDA' && <LambdaFields {...props} />}
    </SpaceBetween>
  );
}
