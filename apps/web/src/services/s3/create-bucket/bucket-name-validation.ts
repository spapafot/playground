const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 63;
const VALID_CHARACTERS = /^[a-z0-9.-]+$/;
const LETTER_OR_NUMBER = /^[a-z0-9]$/;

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
  return null;
}
