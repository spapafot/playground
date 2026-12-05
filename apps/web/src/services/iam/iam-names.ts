const ARN_PATH_SEPARATOR = '/';

/** The policy name is the last segment of its ARN: arn:aws:iam::aws:policy/service-role/<name>. */
export function policyNameFromArn(policyArn: string): string {
  return policyArn.split(ARN_PATH_SEPARATOR).pop() ?? policyArn;
}

/** AWS managed policies live under the "aws" account: arn:aws:iam::aws:policy/<name>. */
export function isAwsManagedPolicyArn(policyArn: string): boolean {
  return policyArn.includes(':aws:policy/');
}
