const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/[a-zA-Z0-9-]{36}$/;

/** Bedrock wants the ARN of a key where it takes one, not an alias. */
export function isKmsKeyArn(text: string): boolean {
  return KMS_KEY_ARN_PATTERN.test(text.trim());
}
