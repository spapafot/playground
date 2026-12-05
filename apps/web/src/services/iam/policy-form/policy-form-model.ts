import type { WizardProps } from '@cloudscape-design/components/wizard';

import { getJsonErrorText } from '../../../utils/json';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { countPolicyCharacters, MAX_POLICY_CHARACTERS } from '../iam-format';
import { hasTagErrors, validateIamTags } from '../iam-tags';
import type { CreatePolicyInput } from '../iam-types';

export const POLICY_WIZARD_I18N: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

export const STEP_INDEX = { permissions: 0, review: 1 } as const;

const MAX_POLICY_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1000;
const POLICY_NAME_PATTERN = /^[\w+=,.@-]+$/;

/** The console's starting document, indented with tabs as its editor shows it. */
export const DEFAULT_POLICY_DOCUMENT = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [{ Sid: 'Statement1', Effect: 'Allow', Action: [], Resource: [] }],
  },
  null,
  '\t',
);

export interface PolicyFormValues {
  document: string;
  policyName: string;
  description: string;
  tags: TagDraft[];
}

export interface PolicyDetailsErrors {
  policyName?: string;
  description?: string;
}

export function createDefaultValues(): PolicyFormValues {
  return { document: DEFAULT_POLICY_DOCUMENT, policyName: '', description: '', tags: [] };
}

export function validateDocument(document: string): string | undefined {
  if (!document.trim()) return 'Enter a policy document.';
  const syntaxError = getJsonErrorText(document);
  if (syntaxError) return syntaxError;
  if (countPolicyCharacters(document) > MAX_POLICY_CHARACTERS) {
    return `The policy can have up to ${MAX_POLICY_CHARACTERS} characters, not counting whitespace.`;
  }
  return undefined;
}

export function validatePolicyDetails(values: PolicyFormValues): PolicyDetailsErrors {
  const errors: PolicyDetailsErrors = {};
  const policyName = values.policyName.trim();
  if (!policyName) {
    errors.policyName = 'Enter a policy name.';
  } else if (policyName.length > MAX_POLICY_NAME_LENGTH) {
    errors.policyName = `The policy name can have up to ${MAX_POLICY_NAME_LENGTH} characters.`;
  } else if (!POLICY_NAME_PATTERN.test(policyName)) {
    errors.policyName = "Use alphanumeric and '+=,.@-_' characters.";
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  return errors;
}

export function isStepValid(stepIndex: number, values: PolicyFormValues): boolean {
  if (stepIndex === STEP_INDEX.permissions) return validateDocument(values.document) === undefined;
  return (
    Object.keys(validatePolicyDetails(values)).length === 0 &&
    !hasTagErrors(validateIamTags(values.tags))
  );
}

export function buildCreatePolicyInput(values: PolicyFormValues): CreatePolicyInput {
  const tags = toTagMap(values.tags);
  const description = values.description.trim();
  return {
    policyName: values.policyName.trim(),
    document: values.document,
    description: description || undefined,
    tags: Object.keys(tags).length > 0 ? tags : undefined,
  };
}
