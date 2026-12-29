import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { testResultLabel } from '../../safeguards-format';
import { EXPECTED_RESULTS, type PolicyTestErrors, type PolicyTestValues } from './policy-test-form';

const THRESHOLD_STEP = 0.01;

const RESULT_OPTIONS = EXPECTED_RESULTS.map((value) => ({ value, label: testResultLabel(value) }));

interface PolicyTestFieldsProps {
  values: PolicyTestValues;
  errors: PolicyTestErrors;
  onChange: (changes: Partial<PolicyTestValues>) => void;
}

/** The fields of a test. */
export function PolicyTestFields({ values, errors, onChange }: PolicyTestFieldsProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <SpaceBetween size="l">
      <FormField
        stretch
        label={
          <>
            Input - <i>optional</i>
          </>
        }
        errorText={errors.input}
      >
        <Textarea
          placeholder="A question or an additional context"
          value={values.input}
          rows={3}
          onChange={({ detail }) => onChange({ input: detail.value })}
        />
      </FormField>
      <FormField stretch label="Output" errorText={errors.output}>
        <Textarea
          placeholder="An answer or a content that you want to test"
          value={values.output}
          rows={3}
          onChange={({ detail }) => onChange({ output: detail.value })}
        />
      </FormField>
      <FormField label="Expected result" errorText={errors.expectedResult}>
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
      <ExpandableSection
        headerText="Additional settings"
        expanded={isOpen || errors.confidenceThreshold !== undefined}
        onChange={({ detail }) => setIsOpen(detail.expanded)}
      >
        <FormField
          label="Confidence threshold"
          description="To validate a test, Automated Reasoning checks first translates the natural language input into logic, then checks that the logic is consistent with the policy rules. Each translated logical set of premises and claims is called a finding. The translation is assigned a confidence score. Findings that are below the threshold are marked ambiguous. If you configure a confidence threshold of 0, you will be able to review all findings."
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
      </ExpandableSection>
    </SpaceBetween>
  );
}
