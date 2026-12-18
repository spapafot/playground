const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 63;
const VALID_CHARACTERS = /^[a-z0-9.-]+$/;
const LETTER_OR_NUMBER = /^[a-z0-9]$/;
const IP_ADDRESS = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/** Prefixes S3 keeps for itself in the names of every bucket type. */
export const RESERVED_BUCKET_PREFIXES = ['xn--', 'sthree-', 'amzn-s3-demo-'];
/** Suffixes S3 keeps for access point aliases and the other bucket types. */
const RESERVED_BUCKET_SUFFIXES = ['-s3alias', '--ol-s3', '.mrap', '--x-s3', '--table-s3'];

interface ReservedAffixes {
  prefixes: readonly string[];
  suffixes: readonly string[];
}

/** The rule a name breaks by starting or ending with what S3 reserves, or null. */
export function reservedAffixError(
  label: string,
  name: string,
  { prefixes, suffixes }: ReservedAffixes,
): string | null {
  const prefix = prefixes.find((reserved) => name.startsWith(reserved));
  if (prefix) return `${label} must not start with "${prefix}".`;
  const suffix = suffixes.find((reserved) => name.endsWith(reserved));
  if (suffix) return `${label} must not end with "${suffix}".`;
  return null;
}

export const BUCKET_NAME_CONSTRAINT =
  'Bucket names must be 3 to 63 characters and unique within the global namespace. Bucket ' +
  'names must also begin and end with a letter or number. Valid characters are a-z, 0-9, ' +
  'periods (.), and hyphens (-).';

/** Returns the message to show under the field, or null when the name follows the rules. */
export function validateBucketName(bucketName: string): string | null {
  if (bucketName.length === 0) {
    return 'Bucket name must not be empty.';
  }
  if (bucketName.length < MIN_NAME_LENGTH || bucketName.length > MAX_NAME_LENGTH) {
    return `Bucket name must be ${MIN_NAME_LENGTH} to ${MAX_NAME_LENGTH} characters long.`;
  }
  if (!VALID_CHARACTERS.test(bucketName)) {
    return 'Bucket name can contain only a-z, 0-9, periods (.), and hyphens (-).';
  }
  const firstCharacter = bucketName.charAt(0);
  const lastCharacter = bucketName.charAt(bucketName.length - 1);
  if (!LETTER_OR_NUMBER.test(firstCharacter) || !LETTER_OR_NUMBER.test(lastCharacter)) {
    return 'Bucket name must begin and end with a letter or number.';
  }
  if (bucketName.includes('..')) {
    return 'Bucket name must not contain two adjacent periods.';
  }
  if (IP_ADDRESS.test(bucketName)) {
    return 'Bucket name must not be formatted as an IP address (for example, 192.168.5.4).';
  }
  return reservedAffixError('Bucket name', bucketName, {
    prefixes: RESERVED_BUCKET_PREFIXES,
    suffixes: RESERVED_BUCKET_SUFFIXES,
  });
}
