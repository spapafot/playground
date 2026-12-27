import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import {
  type CustomMetricDraft,
  type CustomMetricErrors,
  EMPTY_RATING,
  MAX_RATINGS,
  type RatingDraft,
  type ScaleType,
} from './custom-metrics';

const RATING_COLUMNS = [{ colspan: 3 }, { colspan: 6 }, { colspan: 3 }];

interface RatingScaleFieldsProps {
  scaleType: ScaleType;
  ratings: readonly RatingDraft[];
  errors: CustomMetricErrors['ratings'];
  onChange: (ratings: RatingDraft[]) => void;
}

function RatingScaleFields({ scaleType, ratings, errors, onChange }: RatingScaleFieldsProps) {
  function changeRating(index: number, changes: Partial<RatingDraft>): void {
    onChange(
      ratings.map((rating, position) => (position === index ? { ...rating, ...changes } : rating)),
    );
  }

  return (
    <SpaceBetween size="xs">
      {ratings.map((rating, index) => (
        <Grid key={index} gridDefinition={RATING_COLUMNS}>
          <FormField label={`Value ${index + 1}`} errorText={errors[index]?.value}>
            <Input
              value={rating.value}
              inputMode={scaleType === 'number' ? 'decimal' : 'text'}
              onChange={({ detail }) => changeRating(index, { value: detail.value })}
            />
          </FormField>
          <FormField label={`Description ${index + 1}`} errorText={errors[index]?.definition}>
            <Input
              value={rating.definition}
              onChange={({ detail }) => changeRating(index, { definition: detail.value })}
            />
          </FormField>
          <FormField label={<span aria-hidden="true">&nbsp;</span>}>
            <Button
              formAction="none"
              ariaLabel={`Remove rating ${index + 1}`}
              disabled={ratings.length === 1}
              onClick={() => onChange(ratings.filter((_rating, position) => position !== index))}
            >
              Remove
            </Button>
          </FormField>
        </Grid>
      ))}
      <Button
        formAction="none"
        disabled={ratings.length >= MAX_RATINGS}
        onClick={() => onChange([...ratings, EMPTY_RATING])}
      >
        Add rating
      </Button>
    </SpaceBetween>
  );
}

interface CustomMetricFieldsProps {
  metric: CustomMetricDraft;
  position: number;
  errors: CustomMetricErrors | undefined;
  /** The input variables that these jobs offer, such as {{prompt}}. */
  variables: readonly string[];
  onChange: (metric: CustomMetricDraft) => void;
  onRemove: () => void;
}

/** One custom metric; the labels are the ones of AWS's guide. */
export function CustomMetricFields({
  metric,
  position,
  errors,
  variables,
  onChange,
  onRemove,
}: CustomMetricFieldsProps) {
  return (
    <div role="group" aria-label={`Custom metric ${position}`}>
      <SpaceBetween size="m">
        <FormField
          label="Metric name"
          constraintText="Up to 63 letters, numbers, hyphens, underscores and periods."
          errorText={errors?.name}
          secondaryControl={
            <Button
              formAction="none"
              ariaLabel={`Remove custom metric ${position}`}
              onClick={onRemove}
            >
              Remove
            </Button>
          }
        >
          <Input
            value={metric.name}
            onChange={({ detail }) => onChange({ ...metric, name: detail.value })}
          />
        </FormField>
        <FormField
          stretch
          label="Instructions"
          description="Tell the evaluator model what to assess and how, and put the input variables last."
          constraintText={`Input variables: ${variables.map((name) => `{{${name}}}`).join(', ')}. Up to 5000 characters.`}
          errorText={errors?.instructions}
        >
          <Textarea
            rows={6}
            value={metric.instructions}
            onChange={({ detail }) => onChange({ ...metric, instructions: detail.value })}
          />
        </FormField>
        <Checkbox
          checked={metric.hasRatingScale}
          description="Without a scale, the results have explanations but no scores."
          onChange={({ detail }) => onChange({ ...metric, hasRatingScale: detail.checked })}
        >
          Output schema enabled (recommended)
        </Checkbox>
        {metric.hasRatingScale && (
          <FormField label="Scale type">
            <RadioGroup
              value={metric.scaleType}
              items={[
                { value: 'number', label: 'Numerical' },
                { value: 'string', label: 'String' },
              ]}
              onChange={({ detail }) =>
                onChange({ ...metric, scaleType: detail.value as ScaleType })
              }
            />
          </FormField>
        )}
        {metric.hasRatingScale && (
          <RatingScaleFields
            scaleType={metric.scaleType}
            ratings={metric.ratings}
            errors={errors?.ratings ?? []}
            onChange={(ratings) => onChange({ ...metric, ratings })}
          />
        )}
      </SpaceBetween>
    </div>
  );
}
