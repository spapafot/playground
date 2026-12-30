/**
 * An SDK client without settings takes the default AWS profile of the computer, so a test that
 * lacks a mock would call a real account. With these variables it finds neither keys nor a profile.
 */
export const NO_AWS_ACCOUNT = {
  AWS_ACCESS_KEY_ID: 'test',
  AWS_SECRET_ACCESS_KEY: 'test',
  AWS_SESSION_TOKEN: '',
  AWS_PROFILE: '',
  AWS_REGION: 'us-east-1',
  AWS_CONFIG_FILE: 'no-aws-config-in-tests',
  AWS_SHARED_CREDENTIALS_FILE: 'no-aws-credentials-in-tests',
  AWS_EC2_METADATA_DISABLED: 'true',
};

/** Nothing listens there. */
export const UNREACHABLE_ENDPOINT = 'http://127.0.0.1:1';
