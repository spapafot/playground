import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { testResultLabel } from '../../safeguards-format';
import { EXPECTED_RESULTS, type PolicyTestErrors, type PolicyTestValues } from './policy-test-form';

const THRESHOLD_STEP = 0.01;

const RESULT_OPTIONS = EXPECTED_RESULTS.map((value) => ({ value, label: testResultLabel(value) }));

interface PolicyTestFieldsProps {
  values: PolicyTestValues;
  errors: PolicyTestErrors;
  onChange: (changes: Partial<PolicyTestValues>) => void;
}

/** The fields of a test; the names and what they mean come from the AWS docs. */
export function PolicyTestFields({ values, errors, onChange }: PolicyTestFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <>
            Input - <i>optional</i>
          </>
        }
        description="The question that a user might ask your application."
        constraintText="Up to 1,024 characters."
        errorText={errors.input}
      >
        <Textarea
          value={values.input}
          rows={3}
          onChange={({ detail }) => onChange({ input: detail.value })}
        />
      </FormField>
      <FormField
        label="Output"
        description="The response that your foundation model might provide."
        constraintText="Up to 2,048 characters."
        errorText={errors.output}
      >
        <Textarea
          value={values.output}
          rows={4}
          onChange={({ detail }) => onChange({ output: detail.value })}
        />
      </FormField>
      <FormField
        label="Expected result"
        description="The test passes when the check gives this result."
        errorText={errors.expectedResult}
      >
        <Select
          selectedOption={
            values.expectedResult
              ? { value: values.expectedResult, label: testResultLabel(values.expectedResult) }
              : null
          }
          options={RESULT_OPTIONS}
          placeholder="Choose a result"
          onChange={({ detail }) => onChange({ expectedResult: detail.selectedOption.value ?? '' })}
        />
      </FormField>
      <FormField
        label={
          <>
            Confidence threshold - <i>optional</i>
          </>
        }
        description="The minimum confidence level for logic validation. A finding below it counts as an ambiguous translation."
        constraintText="A number from 0 to 1."
        errorText={errors.confidenceThreshold}
      >
        <Input
          type="number"
          inputMode="decimal"
          step={THRESHOLD_STEP}
          value={values.confidenceThreshold}
          onChange={({ detail }) => onChange({ confidenceThreshold: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
