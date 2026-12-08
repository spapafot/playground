import type {
  AddPermissionInput,
  EditablePermission,
  PermissionPrincipalType,
} from '../lambda-types';

export const INVOKE_ACTION = 'lambda:InvokeFunction';
export const MAX_STATEMENT_ID_LENGTH = 100;
// AddPermission's rule for statement IDs, in AWS and the emulator alike
const STATEMENT_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const SERVICE_PRINCIPAL_PATTERN = /^[a-z0-9][a-z0-9.-]*\.amazonaws\.com$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const IAM_PRINCIPAL_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:(root|(user|role)\/\S+)$/;
/** Lambda stores an account ID principal as the account's root ARN. */
const ACCOUNT_ROOT_ARN_PATTERN = /^arn:aws[a-z-]*:iam::(\d{12}):root$/;
const ARN_PATTERN = /^arn:\S+$/;

export interface PermissionFormValues {
  principalType: PermissionPrincipalType;
  statementId: string;
  principal: string;
  sourceArn: string;
  sourceAccount: string;
}

export type PermissionFormErrors = Partial<
  Record<'statementId' | 'principal' | 'sourceArn' | 'sourceAccount', string>
>;

export const EMPTY_PERMISSION_FORM: PermissionFormValues = {
  principalType: 'service',
  statementId: '',
  principal: '',
  sourceArn: '',
  sourceAccount: '',
};

/** The form as an edit opens it; an account root ARN shows as the account ID it came from. */
export function permissionFormValues(
  statementId: string,
  permission: EditablePermission,
): PermissionFormValues {
  const accountId = ACCOUNT_ROOT_ARN_PATTERN.exec(permission.principal)?.[1];
  return {
    principalType: permission.principalType,
    statementId,
    principal: accountId ?? permission.principal,
    sourceArn: permission.sourceArn ?? '',
    sourceAccount: permission.sourceAccount ?? '',
  };
}

function statementIdError(statementId: string): string | undefined {
  if (statementId === '') return 'Enter a statement ID.';
  if (statementId.length > MAX_STATEMENT_ID_LENGTH) {
    return `A statement ID can have up to ${MAX_STATEMENT_ID_LENGTH} characters.`;
  }
  if (!STATEMENT_ID_PATTERN.test(statementId)) {
    return 'Use only letters, numbers, hyphens (-) and underscores (_).';
  }
  return undefined;
}

function principalError(principalType: PermissionPrincipalType, principal: string) {
  if (principalType === 'service') {
    return SERVICE_PRINCIPAL_PATTERN.test(principal)
      ? undefined
      : 'Enter a service principal, such as sns.amazonaws.com.';
  }
  return ACCOUNT_ID_PATTERN.test(principal) || IAM_PRINCIPAL_ARN_PATTERN.test(principal)
    ? undefined
    : 'Enter a 12-digit account ID or the ARN of an IAM user or role.';
}

/**
 * Checks the Add permissions form. Source ARN and source account only apply to a service
 * principal; for an account they are left out of the request.
 */
export function validatePermissionForm(values: PermissionFormValues): {
  errors: PermissionFormErrors;
  input: AddPermissionInput | null;
} {
  const statementId = values.statementId.trim();
  const principal = values.principal.trim();
  const isService = values.principalType === 'service';
  const sourceArn = isService ? values.sourceArn.trim() : '';
  const sourceAccount = isService ? values.sourceAccount.trim() : '';
  const errors: PermissionFormErrors = {
    statementId: statementIdError(statementId),
    principal: principalError(values.principalType, principal),
    sourceArn:
      sourceArn === '' || ARN_PATTERN.test(sourceArn)
        ? undefined
        : 'Enter an ARN that starts with arn:.',
    sourceAccount:
      sourceAccount === '' || ACCOUNT_ID_PATTERN.test(sourceAccount)
        ? undefined
        : 'Enter a 12-digit account ID.',
  };
  if (Object.values(errors).some((error) => error !== undefined)) {
    return { errors, input: null };
  }
  return {
    errors: {},
    input: {
      statementId,
      principal,
      action: INVOKE_ACTION,
      sourceArn: sourceArn || undefined,
      sourceAccount: sourceAccount || undefined,
    },
  };
}
