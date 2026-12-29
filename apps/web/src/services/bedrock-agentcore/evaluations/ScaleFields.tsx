import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { RatingScaleType } from './evaluations-types';
import {
  EMPTY_RATING_LEVEL,
  type EvaluatorFormErrors,
  type EvaluatorFormValues,
  MAX_RATING_LEVELS,
  type RatingLevelRow,
} from './evaluator-form';

interface ScaleFieldsProps {
  values: EvaluatorFormValues;
  errors: EvaluatorFormErrors | null;
  onChange: (changes: Partial<EvaluatorFormValues>) => void;
}

/** "Scale type" and the rows of "Scale definitions". */
export function ScaleFields({ values, errors, onChange }: ScaleFieldsProps) {
  const { ratingLevels, scaleType } = values;
  const isNumerical = scaleType === 'NUMERICAL';
  const free = Math.max(MAX_RATING_LEVELS - ratingLevels.length, 0);

  function changeLevel(index: number, changes: Partial<RatingLevelRow>): void {
    onChange({
      ratingLevels: ratingLevels.map((level, levelIndex) =>
        levelIndex === index ? { ...level, ...changes } : level,
      ),
    });
  }

  function control(field: keyof RatingLevelRow) {
    return (level: RatingLevelRow, index: number) => (
      <Input
        value={level[field]}
        inputMode={field === 'value' ? 'decimal' : undefined}
        onChange={({ detail }) => changeLevel(index, { [field]: detail.value })}
      />
    );
  }

  const valueColumn = {
    label: 'Value',
    control: control('value'),
    errorText: (_level: RatingLevelRow, index: number) => errors?.ratingLevels?.[index]?.value,
  };

  return (
    <SpaceBetween size="l">
      <FormField label="Scale type">
        <RadioGroup
          ariaLabel="Scale type"
          value={scaleType}
          onChange={({ detail }) => onChange({ scaleType: detail.value as RatingScaleType })}
          items={[
            { value: 'NUMERICAL', label: 'Define scale as numeric values' },
            { value: 'CATEGORICAL', label: 'Define scale as string values' },
          ]}
        />
      </FormField>
      <FormField label="Scale definitions" errorText={errors?.scale}>
        <AttributeEditor
          items={ratingLevels}
          addButtonText="Add another scale definition"
          disableAddButton={free === 0}
          additionalInfo={`you can add ${free} more scale ${free === 1 ? 'definition' : 'definitions'}`}
          gridLayout={[
            { rows: [isNumerical ? [2, 2, 4] : [2, 4]], removeButton: { width: 'auto' } },
          ]}
          customRowActions={({ itemIndex }) => (
            <Button
              formAction="none"
              iconName="remove"
              ariaLabel={`Remove scale definition ${itemIndex + 1}`}
              onClick={() =>
                onChange({ ratingLevels: ratingLevels.filter((_level, at) => at !== itemIndex) })
              }
            />
          )}
          definition={[
            ...(isNumerical ? [valueColumn] : []),
            {
              label: 'Label',
              control: control('label'),
              errorText: (_level, index) => errors?.ratingLevels?.[index]?.label,
            },
            { label: 'Definition', control: control('definition') },
          ]}
          onAddButtonClick={() => onChange({ ratingLevels: [...ratingLevels, EMPTY_RATING_LEVEL] })}
        />
      </FormField>
    </SpaceBetween>
  );
}
