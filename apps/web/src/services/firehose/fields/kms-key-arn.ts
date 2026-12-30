const KEY_ARN_PATTERN = /^arn:[^:]+:kms:[^:]+:\d{12}:key\/.+$/;

/** Firehose takes only the ARN of a key, no ID and no alias. */
export function findKeyArnError(keyArn: string): string | undefined {
  return KEY_ARN_PATTERN.test(keyArn.trim()) ? undefined : 'Choose a key or enter its ARN.';
}
