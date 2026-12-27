import { DEFAULT_ACCOUNT_ID } from '../../../config';
import { getJsonErrorText } from '../../../utils/json';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { hasTagErrors, validateIamTags } from '../iam-tags';
import type { CreateRoleInput } from '../iam-types';
import { validateInlinePolicyName } from '../inline-policies/inline-policy-model';
import { chosenBoundaryArn, validateBoundaryChoice } from '../permissions-boundary/boundary-choice';
import {
  DEFAULT_POLICY_DOCUMENT,
  type EditorMode,
  validateDocument,
} from '../policy-form/policy-form-model';
import type { VisualPolicy } from '../policy-visual/policy-visual-model';

export type TrustedEntityType =
  'AWS_SERVICE' | 'AWS_ACCOUNT' | 'WEB_IDENTITY' | 'SAML' | 'CUSTOM_TRUST_POLICY';
export type SamlAccess = 'programmatic' | 'console';
/** Create role step 2: attach managed policies, or embed a new inline policy. */
export type PermissionsChoice = 'existing' | 'inline';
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
 * Services Playground covers that assume roles. Only the Lambda description is verbatim from
 * the console; the others follow its wording (convention). Custom trust policy takes any other.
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
    value: 'amplify',
    serviceLabel: 'Amplify',
    useCaseLabel: 'Amplify',
    description: 'Allows Amplify to call AWS services on your behalf.',
    principal: 'amplify.amazonaws.com',
  },
  {
    value: 'bedrock',
    serviceLabel: 'Bedrock',
    useCaseLabel: 'Bedrock',
    description: 'Allows Amazon Bedrock to call AWS services on your behalf.',
    principal: 'bedrock.amazonaws.com',
  },
  {
    value: 'bedrock-agentcore',
    serviceLabel: 'Bedrock AgentCore',
    useCaseLabel: 'Bedrock AgentCore',
    description: 'Allows Amazon Bedrock AgentCore to call AWS services on your behalf.',
    principal: 'bedrock-agentcore.amazonaws.com',
  },
  {
    value: 'ec2',
    serviceLabel: 'EC2',
    useCaseLabel: 'EC2',
    description: 'Allows EC2 instances to call AWS services on your behalf.',
    principal: 'ec2.amazonaws.com',
  },
  {
    value: 'ecs-tasks',
    serviceLabel: 'Elastic Container Service',
    useCaseLabel: 'Elastic Container Service Task',
    description: 'Allows ECS tasks to call AWS services on your behalf.',
    principal: 'ecs-tasks.amazonaws.com',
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
  {
    value: 'rds-monitoring',
    serviceLabel: 'RDS',
    useCaseLabel: 'RDS - Enhanced Monitoring',
    description: 'Allows RDS to send Enhanced Monitoring metrics to CloudWatch Logs.',
    principal: 'monitoring.rds.amazonaws.com',
  },
  {
    value: 's3-batch-operations',
    serviceLabel: 'S3',
    useCaseLabel: 'S3 Batch Operations',
    description: 'Allows S3 Batch Operations to call AWS services on your behalf.',
    principal: 'batchoperations.s3.amazonaws.com',
  },
  {
    value: 'sns',
    serviceLabel: 'SNS',
    useCaseLabel: 'SNS',
    description: 'Allows SNS to call CloudWatch Logs on your behalf.',
    principal: 'sns.amazonaws.com',
  },
];

export interface WebIdentityProvider {
  /** The Select value: a built-in provider's key, or an OpenID Connect provider's ARN. */
  value: string;
  label: string;
  /** The Federated principal of the trust policy. */
  principal: string;
  /** The condition key that names the audience, for example "accounts.google.com:aud". */
  audienceKey: string;
  /** Label of the audience field. */
  audienceLabel: string;
}

/** The web identity providers the console offers in every account. */
export const BUILT_IN_WEB_IDENTITY_PROVIDERS: WebIdentityProvider[] = [
  {
    value: 'cognito',
    label: 'Amazon Cognito',
    principal: 'cognito-identity.amazonaws.com',
    audienceKey: 'cognito-identity.amazonaws.com:aud',
    audienceLabel: 'Identity pool ID',
  },
  {
    value: 'amazon',
    label: 'Login with Amazon',
    principal: 'www.amazon.com',
    audienceKey: 'www.amazon.com:app_id',
    audienceLabel: 'Application ID',
  },
  {
    value: 'facebook',
    label: 'Facebook',
    principal: 'graph.facebook.com',
    audienceKey: 'graph.facebook.com:app_id',
    audienceLabel: 'Application ID',
  },
  {
    value: 'google',
    label: 'Google',
    principal: 'accounts.google.com',
    audienceKey: 'accounts.google.com:aud',
    audienceLabel: 'Audience',
  },
];

/** An account's OpenID Connect provider as a web identity choice. */
export function toOidcWebIdentityProvider(arn: string, name: string): WebIdentityProvider {
  return {
    value: arn,
    label: name,
    principal: arn,
    audienceKey: `${name}:aud`,
    audienceLabel: 'Audience',
  };
}

/** The keys "Allow programmatic access only" can check, as the console lists them. */
export const SAML_ATTRIBUTES = [
  'SAML:aud',
  'SAML:edupersonaffiliation',
  'SAML:edupersonorgdn',
  'SAML:edupersonprincipalname',
  'SAML:iss',
  'SAML:namequalifier',
  'SAML:sub',
  'SAML:sub_type',
];

export const SAML_CONSOLE_AUDIENCE = 'https://signin.aws.amazon.com/saml';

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
  /** Web identity: the chosen provider and its audience. */
  webIdentityProvider: WebIdentityProvider | null;
  webIdentityAudience: string;
  /** SAML 2.0 federation: the provider ARN, the access kind and the programmatic condition. */
  samlProviderArn: string | null;
  samlAccess: SamlAccess;
  samlAttribute: string;
  samlAttributeValue: string;
  permissionsChoice: PermissionsChoice;
  policyArns: string[];
  inlinePolicyName: string;
  inlinePolicyDocument: string;
  /** What was edited in the visual editor. Null after an edit of the JSON. */
  inlinePolicyDraft: VisualPolicy | null;
  inlinePolicyEditorMode: EditorMode;
  usesBoundary: boolean;
  boundaryArn: string | null;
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
  webIdentityProvider?: string;
  webIdentityAudience?: string;
  samlProviderArn?: string;
  samlAttributeValue?: string;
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
    webIdentityProvider: null,
    webIdentityAudience: '',
    samlProviderArn: null,
    samlAccess: 'console',
    samlAttribute: 'SAML:aud',
    samlAttributeValue: '',
    permissionsChoice: 'existing',
    policyArns: [],
    inlinePolicyName: '',
    inlinePolicyDocument: DEFAULT_POLICY_DOCUMENT,
    inlinePolicyDraft: null,
    inlinePolicyEditorMode: 'visual',
    usesBoundary: false,
    boundaryArn: null,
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

function generatedPolicy(
  principal: Record<string, string | string[]>,
  action = 'sts:AssumeRole',
  condition?: Record<string, Record<string, string>>,
): string {
  return JSON.stringify(
    {
      Version: POLICY_VERSION,
      Statement: [
        {
          Effect: 'Allow',
          Action: [action],
          Principal: principal,
          ...(condition ? { Condition: condition } : {}),
        },
      ],
    },
    null,
    GENERATED_POLICY_INDENT,
  );
}

function samlTrustPolicy(values: RoleWizardValues): string {
  const [key, value] =
    values.samlAccess === 'console'
      ? ['SAML:aud', SAML_CONSOLE_AUDIENCE]
      : [values.samlAttribute, values.samlAttributeValue.trim()];
  return generatedPolicy({ Federated: values.samlProviderArn ?? '' }, 'sts:AssumeRoleWithSAML', {
    StringEquals: { [key]: value },
  });
}

/** The trust policy step 1 describes, as step 3 shows it and the API receives it. */
export function buildTrustPolicy(values: RoleWizardValues): string {
  if (values.entityType === 'CUSTOM_TRUST_POLICY') return values.customTrustPolicy;
  if (values.entityType === 'WEB_IDENTITY') {
    const provider = values.webIdentityProvider;
    return generatedPolicy(
      { Federated: provider?.principal ?? '' },
      'sts:AssumeRoleWithWebIdentity',
      provider
        ? { StringEquals: { [provider.audienceKey]: values.webIdentityAudience.trim() } }
        : undefined,
    );
  }
  if (values.entityType === 'SAML') return samlTrustPolicy(values);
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
  if (values.entityType === 'WEB_IDENTITY') {
    if (!values.webIdentityProvider) return { webIdentityProvider: 'Choose an identity provider.' };
    return values.webIdentityAudience.trim()
      ? {}
      : {
          webIdentityAudience: `Enter the ${values.webIdentityProvider.audienceLabel.toLowerCase()}.`,
        };
  }
  if (values.entityType === 'SAML') {
    if (!values.samlProviderArn) return { samlProviderArn: 'Choose a SAML 2.0 provider.' };
    return values.samlAccess === 'console' || values.samlAttributeValue.trim()
      ? {}
      : { samlAttributeValue: 'Enter the value the attribute must have.' };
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

export interface PermissionsErrors {
  inlinePolicyName?: string;
  inlinePolicyDocument?: string;
  boundaryArn?: string;
}

export function validatePermissions(values: RoleWizardValues): PermissionsErrors {
  const errors: PermissionsErrors = {};
  if (values.permissionsChoice === 'inline') {
    const documentError = validateDocument(
      values.inlinePolicyDocument,
      values.inlinePolicyEditorMode,
      values.inlinePolicyDraft,
    );
    if (documentError) errors.inlinePolicyDocument = documentError;
    const nameError = validateInlinePolicyName(values.inlinePolicyName, [], '');
    if (nameError) errors.inlinePolicyName = nameError;
  }
  const boundaryError = validateBoundaryChoice(values);
  if (boundaryError) errors.boundaryArn = boundaryError;
  return errors;
}

export function isStepValid(stepIndex: number, values: RoleWizardValues): boolean {
  if (stepIndex === STEP_INDEX.trustedEntity) {
    return Object.keys(validateTrustedEntity(values)).length === 0;
  }
  if (stepIndex === STEP_INDEX.permissions) {
    return Object.keys(validatePermissions(values)).length === 0;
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
    policyArns:
      values.permissionsChoice === 'existing' && values.policyArns.length > 0
        ? values.policyArns
        : undefined,
    inlinePolicy:
      values.permissionsChoice === 'inline'
        ? { policyName: values.inlinePolicyName.trim(), document: values.inlinePolicyDocument }
        : undefined,
    permissionsBoundaryArn: chosenBoundaryArn(values),
  };
}
