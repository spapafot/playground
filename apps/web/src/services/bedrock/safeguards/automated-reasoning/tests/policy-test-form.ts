import type { FieldTexts } from '../../../../../utils/edited-form';
import { reapplyFields } from '../../../../../utils/edited-form';
import { testResultLabel } from '../../safeguards-format';
import type { PolicyTest, PolicyTestSettings } from './policy-tests-types';

export const MAX_INPUT_LENGTH = 1024;
export const MAX_OUTPUT_LENGTH = 2048;

export const EXPECTED_RESULTS = [
  'VALID',
  'INVALID',
  'SATISFIABLE',
  'IMPOSSIBLE',
  'TRANSLATION_AMBIGUOUS',
  'TOO_COMPLEX',
  'NO_TRANSLATION',
] as const;

export interface PolicyTestValues {
  input: string;
  output: string;
  /** Empty until one is chosen. */
  expectedResult: string;
  /** A number as typed, empty for none. */
  confidenceThreshold: string;
}

export type PolicyTestErrors = Partial<Record<keyof PolicyTestValues, string>>;

/** A new test starts as in the console: it expects "Valid" and shows every finding. */
export const NEW_TEST_VALUES: PolicyTestValues = {
  input: '',
  output: '',
  expectedResult: 'VALID',
  confidenceThreshold: '0.0',
};

export function testValues(test: PolicyTest): PolicyTestValues {
  return {
    input: test.input ?? '',
    output: test.output ?? '',
    expectedResult: test.expectedResult ?? '',
    confidenceThreshold: test.confidenceThreshold?.toString() ?? '',
  };
}

/** The expected result belongs to the texts, so a change elsewhere never mixes the three. */
export function reapplyTestValues(
  opened: PolicyTestValues,
  current: PolicyTestValues,
  reopened: PolicyTestValues,
): PolicyTestValues {
  return reapplyFields(opened, current, reopened, [['input', 'output', 'expectedResult']]);
}

export function describeTest(values: PolicyTestValues): FieldTexts {
  return {
    Input: values.input,
    Output: values.output,
    'Expected result': values.expectedResult && testResultLabel(values.expectedResult),
    'Confidence threshold': values.confidenceThreshold,
  };
}

function validateThreshold(text: string): string | undefined {
  if (text.trim() === '') return undefined;
  const threshold = Number(text);
  return threshold >= 0 && threshold <= 1 ? undefined : 'Enter a number from 0 to 1.';
}

export function validateTest(values: PolicyTestValues): PolicyTestErrors {
  const errors: PolicyTestErrors = {};
  if (values.input.length > MAX_INPUT_LENGTH) {
    errors.input = 'The input can have up to 1,024 characters.';
  }
  if (values.output.trim() === '') errors.output = 'Enter an output.';
  else if (values.output.length > MAX_OUTPUT_LENGTH) {
    errors.output = 'The output can have up to 2,048 characters.';
  }
  if (!values.expectedResult) errors.expectedResult = 'Choose the result that you expect.';
  const threshold = validateThreshold(values.confidenceThreshold);
  if (threshold) errors.confidenceThreshold = threshold;
  return errors;
}

export function toTestSettings(values: PolicyTestValues): PolicyTestSettings {
  const threshold = values.confidenceThreshold.trim();
  return {
    input: values.input || undefined,
    output: values.output,
    expectedResult: values.expectedResult || undefined,
    confidenceThreshold: threshold === '' ? undefined : Number(threshold),
  };
}
