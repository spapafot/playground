const NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
const VPC_ID_PATTERN = /^vpc-[a-z0-9]+$/;
const RESERVED_SUFFIX = '-s3alias';

/** The reason a name is refused, or undefined for a valid one. */
export function accessPointNameError(name: string): string | undefined {
  if (!name) return 'Enter an access point name.';
  if (!NAME_PATTERN.test(name)) {
    return (
      'Use 3 to 50 lowercase letters, numbers and hyphens. ' +
      'The name must begin and end with a letter or a number.'
    );
  }
  if (name.endsWith(RESERVED_SUFFIX)) {
    return `Names that end in "${RESERVED_SUFFIX}" are reserved for access point aliases.`;
  }
  return undefined;
}

export function vpcIdError(vpcId: string): string | undefined {
  return VPC_ID_PATTERN.test(vpcId)
    ? undefined
    : 'Enter a VPC ID, for example vpc-1234567890abcdef0.';
}
