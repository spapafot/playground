import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ResourceSelectField } from '../components/ResourceSelectField';
import { useEvaluationConfigurations } from '../evaluations/evaluations-queries';
import { type EvaluationValues, withSharedEvaluation } from './ab-test-form';
import { idOfArn } from './optimizations-format';

interface EvaluationFieldsProps {
  value: EvaluationValues;
  onChange: (value: EvaluationValues) => void;
  errorText?: string | null;
}

type ArnField = Exclude<keyof EvaluationValues, 'isShared'>;

/** Built without a capture: the evaluation configuration that measures the variants. */
export function EvaluationFields({ value, onChange, errorText }: EvaluationFieldsProps) {
  const query = useEvaluationConfigurations();

  function renderField(field: ArnField, label: string) {
    const arn = value[field];
    return (
      <ResourceSelectField
        label={label}
        resourceLabel="evaluation configurations"
        placeholder="Choose an evaluation configuration"
        query={query}
        toOption={(configuration) => ({
          value: configuration.arn,
          label: configuration.name,
          description: configuration.description ?? undefined,
        })}
        value={arn}
        storedLabel={idOfArn(arn)}
        onChange={(newArn) => onChange({ ...value, [field]: newArn })}
        errorText={arn ? undefined : errorText}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={value.isShared}
        onChange={({ detail }) => onChange(withSharedEvaluation(value, detail.checked))}
      >
        Use one evaluation configuration for both variants
      </Checkbox>
      {value.isShared ? (
        renderField('sharedArn', 'Evaluation configuration')
      ) : (
        <SpaceBetween size="l">
          {renderField('controlArn', 'Evaluation configuration of the control')}
          {renderField('treatmentArn', 'Evaluation configuration of the treatment')}
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
