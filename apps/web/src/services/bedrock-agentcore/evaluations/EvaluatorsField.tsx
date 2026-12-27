import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';

import {
  formatEvaluatorType,
  isBuiltIn,
  isChanging,
  isDeletedEvaluator,
} from './evaluations-format';
import { useEvaluators } from './evaluations-queries';
import type { EvaluatorSummary } from './evaluations-types';

interface EvaluatorsFieldProps {
  value: readonly string[];
  onChange: (evaluatorIds: string[]) => void;
  constraintText: string;
  errorText?: string;
}

function toOption({ id, name, type }: EvaluatorSummary) {
  return { value: id, label: name, description: formatEvaluatorType(type) };
}

/** The built-in evaluators and those of the user. */
export function EvaluatorsField({
  value,
  onChange,
  constraintText,
  errorText,
}: EvaluatorsFieldProps) {
  const { data, isPending, error, refetch } = useEvaluators();
  const evaluators = data ?? [];
  const custom = evaluators.filter((evaluator) => !isBuiltIn(evaluator) && !isChanging(evaluator));
  const options = evaluators.map(toOption);
  return (
    <FormField label="Evaluators" constraintText={constraintText} errorText={errorText}>
      <Multiselect
        selectedOptions={value.map(
          (id) =>
            options.find((option) => option.value === id) ?? {
              value: id,
              label: isDeletedEvaluator(id, data) ? `${id} (deleted)` : id,
            },
        )}
        options={[
          { label: 'Built-in evaluators', options: evaluators.filter(isBuiltIn).map(toOption) },
          ...(custom.length > 0
            ? [{ label: 'Custom evaluators', options: custom.map(toOption) }]
            : []),
        ]}
        placeholder="Choose evaluators"
        filteringType="auto"
        filteringPlaceholder="Find evaluators"
        filteringAriaLabel="Find evaluators"
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading evaluators"
        errorText="The evaluators could not be loaded."
        recoveryText="Retry"
        onLoadItems={() => {
          if (error) void refetch();
        }}
        empty="No evaluators"
        invalid={Boolean(errorText)}
        onChange={({ detail }) =>
          onChange(detail.selectedOptions.map((option) => option.value ?? ''))
        }
      />
    </FormField>
  );
}
