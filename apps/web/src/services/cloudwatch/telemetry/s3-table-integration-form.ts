import { serviceRoleError, type ServiceRoleChoice } from '../../../components/service-role';
import type { CreateS3TableIntegrationInput, S3TableEncryptionAlgorithm } from './telemetry-types';

/** The service that writes log events into the tables, and so assumes the integration's role. */
export const S3_TABLE_INTEGRATION_PRINCIPAL = 'logs.amazonaws.com';
/** The start of the suggested name of a new role, as the console's role names read. */
export const S3_TABLE_INTEGRATION_ROLE_PREFIX = 'CloudWatchLogsS3TablesRole';

// The key ARN form the API stores; an alias or a key ID is not enough
const KMS_KEY_ARN_PATTERN = /^arn:aws[a-zA-Z-]*:kms:[a-z0-9-]+:\d{12}:key\/(mrk-)?[a-f0-9-]+$/;

export interface S3TableIntegrationFormValues {
  algorithm: S3TableEncryptionAlgorithm;
  /** The KMS key for aws:kms encryption; ignored for Amazon S3 managed keys. */
  kmsKeyArn: string;
  role: ServiceRoleChoice;
}

export interface S3TableIntegrationFormErrors {
  kmsKeyArn?: string;
  role?: string;
}

export function validateS3TableIntegration(
  values: S3TableIntegrationFormValues,
): S3TableIntegrationFormErrors {
  const errors: S3TableIntegrationFormErrors = {};
  if (values.algorithm === 'aws:kms') {
    const key = values.kmsKeyArn.trim();
    if (key === '') {
      errors.kmsKeyArn = 'Choose a KMS key.';
    } else if (!KMS_KEY_ARN_PATTERN.test(key)) {
      errors.kmsKeyArn =
        'Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>.';
    }
  }
  const roleError = serviceRoleError(values.role);
  if (roleError !== null) errors.role = roleError;
  return errors;
}

export function toCreateS3TableIntegrationInput(
  values: S3TableIntegrationFormValues,
): CreateS3TableIntegrationInput {
  return {
    role:
      values.role.mode === 'new'
        ? { newRoleName: values.role.roleName }
        : { roleArn: values.role.roleArn ?? '' },
    encryption:
      values.algorithm === 'aws:kms'
        ? { algorithm: 'aws:kms', kmsKeyArn: values.kmsKeyArn.trim() }
        : { algorithm: 'AES256', kmsKeyArn: null },
  };
}
