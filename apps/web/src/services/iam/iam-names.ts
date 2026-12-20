const ARN_PATH_SEPARATOR = '/';
/** arn:<partition>:iam::<account id or "aws">:policy/<path><name> */
const POLICY_ARN = /^arn:aws[\w-]*:iam::(?:\d{12}|aws):policy\/.+/;

/** The policy name is the last segment of its ARN: arn:aws:iam::aws:policy/service-role/<name>. */
export function policyNameFromArn(policyArn: string): string {
  return policyArn.split(ARN_PATH_SEPARATOR).pop() ?? policyArn;
}

/** A policy page URL that holds no policy ARN can't name a policy, so it needs no request. */
export function isPolicyArn(value: string): boolean {
  return POLICY_ARN.test(value);
}

/** AWS managed policies live under the "aws" account: arn:aws:iam::aws:policy/<name>. */
export function isAwsManagedPolicyArn(policyArn: string): boolean {
  return policyArn.includes(':aws:policy/');
}
