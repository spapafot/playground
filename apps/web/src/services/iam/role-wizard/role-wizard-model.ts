import { DEFAULT_ACCOUNT_ID } from '../../../config';
import { getJsonErrorText } from '../../../utils/json';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { hasTagErrors, validateIamTags } from '../iam-tags';
import type { CreateRoleInput } from '../iam-types';

export type TrustedEntityType = 'AWS_SERVICE' | 'AWS_ACCOUNT' | 'CUSTOM_TRUST_POLICY';
export type AccountScope = 'this' | 'other';

export const STEP_INDEX = { trustedEntity: 0, permissions: 1, review: 2 } as const;
export const STEP_TITLES = ['Select trusted entity', 'Add permissions', 'Name, review, and create'];

const MAX_ROLE_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1000;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]+$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const POLICY_VERSION = '2012-10-17';
const GENERATED_POLICY_INDENT = 4;

export interface ServiceUseCase {
  /** The service's Select value, also the use case radio value. */
  value: string;
  /** Option label in "Service or use case". */
  serviceLabel: string;
  /** Radio label under the Select. */
  useCaseLabel: string;
  /** Radio description, and the role description step 3 proposes. */
  description: string;
  principal: string;
}

/**
 * Services the emulator runs that assume roles. Only the Lambda description is verbatim from
 * the console; the others follow its wording (convention).
 */
export const SERVICE_USE_CASES: ServiceUseCase[] = [
  {
    value: 'apigateway',
    serviceLabel: 'API Gateway',
    useCaseLabel: 'API Gateway',
    description: 'Allows API Gateway to push logs to CloudWatch Logs.',
    principal: 'apigateway.amazonaws.com',
  },
  {
    value: 'ec2',
    serviceLabel: 'EC2',
    useCaseLabel: 'EC2',
    description: 'Allows EC2 instances to call AWS services on your behalf.',
    principal: 'ec2.amazonaws.com',
  },
  {
    value: 'events',
    serviceLabel: 'EventBridge',
    useCaseLabel: 'EventBridge',
    description: 'Allows EventBridge to invoke targets and call AWS services on your behalf.',
    principal: 'events.amazonaws.com',
  },
  {
    value: 'lambda',
    serviceLabel: 'Lambda',
    useCaseLabel: 'Lambda',
    description: 'Allows Lambda functions to call AWS services on your behalf.',
    principal: 'lambda.amazonaws.com',
  },
];

/** The console's starting point for "Custom trust policy", indented with tabs as it is. */
export const DEFAULT_CUSTOM_TRUST_POLICY = JSON.stringify(
  {
    Version: POLICY_VERSION,
    Statement: [{ Sid: 'Statement1', Effect: 'Allow', Principal: {}, Action: 'sts:AssumeRole' }],
  },
  null,
  '\t',
);

export interface RoleWizardValues {
  entityType: TrustedEntityType;
  serviceValue: string | null;
  accountScope: AccountScope;
  otherAccountId: string;
  customTrustPolicy: string;
  policyArns: string[];
  roleName: string;
  description: string;
  /** Until the user edits it, the description follows the chosen use case. */
  isDescriptionEdited: boolean;
  tags: TagDraft[];
}

export interface TrustedEntityErrors {
  serviceValue?: string;
  otherAccountId?: string;
  customTrustPolicy?: string;
}

export interface RoleDetailsErrors {
  roleName?: string;
  description?: string;
}

export function createDefaultValues(): RoleWizardValues {
  return {
    entityType: 'AWS_SERVICE',
    serviceValue: null,
    accountScope: 'this',
    otherAccountId: '',
    customTrustPolicy: DEFAULT_CUSTOM_TRUST_POLICY,
    policyArns: [],
    roleName: '',
    description: '',
    isDescriptionEdited: false,
    tags: [],
  };
}

export function findUseCase(serviceValue: string | null): ServiceUseCase | undefined {
  return SERVICE_USE_CASES.find((useCase) => useCase.value === serviceValue);
}

/** Picks a service and, unless the user wrote their own, its description for step 3. */
export function selectService(values: RoleWizardValues, serviceValue: string): RoleWizardValues {
  const useCase = findUseCase(serviceValue);
  return {
    ...values,
    serviceValue,
    description: values.isDescriptionEdited ? values.description : (useCase?.description ?? ''),
  };
}

function generatedPolicy(principal: Record<string, string[]>): string {
  return JSON.stringify(
    {
      Version: POLICY_VERSION,
      Statement: [{ Effect: 'Allow', Action: ['sts:AssumeRole'], Principal: principal }],
    },
    null,
    GENERATED_POLICY_INDENT,
  );
}

/** The trust policy step 1 describes, as step 3 shows it and the API receives it. */
export function buildTrustPolicy(values: RoleWizardValues): string {
  if (values.entityType === 'CUSTOM_TRUST_POLICY') return values.customTrustPolicy;
  if (values.entityType === 'AWS_ACCOUNT') {
    const accountId =
      values.accountScope === 'this' ? DEFAULT_ACCOUNT_ID : values.otherAccountId.trim();
    return generatedPolicy({ AWS: [`arn:aws:iam::${accountId}:root`] });
  }
  const principal = findUseCase(values.serviceValue)?.principal;
  return generatedPolicy({ Service: principal ? [principal] : [] });
}

export function validateTrustedEntity(values: RoleWizardValues): TrustedEntityErrors {
  if (values.entityType === 'AWS_SERVICE') {
    return findUseCase(values.serviceValue)
      ? {}
      : { serviceValue: 'Choose a service or use case.' };
  }
  if (values.entityType === 'AWS_ACCOUNT') {
    const isValid =
      values.accountScope === 'this' || ACCOUNT_ID_PATTERN.test(values.otherAccountId.trim());
    return isValid ? {} : { otherAccountId: 'Enter a 12-digit account ID.' };
  }
  if (!values.customTrustPolicy.trim()) return { customTrustPolicy: 'Enter a trust policy.' };
  const syntaxError = getJsonErrorText(values.customTrustPolicy);
  return syntaxError ? { customTrustPolicy: syntaxError } : {};
}

export function validateRoleDetails(values: RoleWizardValues): RoleDetailsErrors {
  const errors: RoleDetailsErrors = {};
  const roleName = values.roleName.trim();
  if (!roleName) {
    errors.roleName = 'Enter a role name.';
  } else if (roleName.length > MAX_ROLE_NAME_LENGTH) {
    errors.roleName = `The role name can have up to ${MAX_ROLE_NAME_LENGTH} characters.`;
  } else if (!ROLE_NAME_PATTERN.test(roleName)) {
    errors.roleName = "Use alphanumeric and '+=,.@-_' characters.";
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  return errors;
}

export function isStepValid(stepIndex: number, values: RoleWizardValues): boolean {
  if (stepIndex === STEP_INDEX.trustedEntity) {
    return Object.keys(validateTrustedEntity(values)).length === 0;
  }
  if (stepIndex === STEP_INDEX.review) {
    return (
      Object.keys(validateRoleDetails(values)).length === 0 &&
      !hasTagErrors(validateIamTags(values.tags))
    );
  }
  return true;
}

export function buildCreateRoleInput(values: RoleWizardValues): CreateRoleInput {
  const tags = toTagMap(values.tags);
  const description = values.description.trim();
  return {
    roleName: values.roleName.trim(),
    trustPolicy: buildTrustPolicy(values),
    description: description || undefined,
    tags: Object.keys(tags).length > 0 ? tags : undefined,
    policyArns: values.policyArns.length > 0 ? values.policyArns : undefined,
  };
}
