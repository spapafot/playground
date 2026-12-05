import { describe, expect, it } from 'vitest';

import { createLoggingConfig, LOG_GROUP_NAME, ROLE_ARN } from '../customization-test-data';
import {
  hasLoggingFormErrors,
  isSameForm,
  toFormValues,
  toInvocationLogging,
  validateLoggingForm,
} from './invocation-logging-form';

const ROLE_NAME = 'AmazonBedrockLoggingRole_ab12';

describe('invocation-logging-form', () => {
  it('should start turned off with every shown data type and S3 only when nothing is saved', () => {
    // Act
    const values = toFormValues(null, ROLE_NAME);

    // Assert
    expect(values).toEqual({
      enabled: false,
      dataTypes: { text: true, image: true, embedding: true, video: true, audio: false },
      destination: 's3',
      s3Uri: '',
      logGroupName: null,
      serviceRole: { mode: 'new', roleName: ROLE_NAME },
      largeDataS3Uri: '',
    });
    expect(hasLoggingFormErrors(validateLoggingForm(values))).toBe(false);
  });

  it('should read a CloudWatch-only configuration with its role as an existing role', () => {
    // Arrange
    const config = createLoggingConfig({
      s3Uri: null,
      cloudWatch: { logGroupName: LOG_GROUP_NAME, roleArn: ROLE_ARN, largeDataS3Uri: 's3://b/l' },
    });

    // Act
    const values = toFormValues(config, ROLE_NAME);

    // Assert
    expect(values).toMatchObject({
      enabled: true,
      destination: 'cloudWatch',
      logGroupName: LOG_GROUP_NAME,
      serviceRole: { mode: 'existing', roleArn: ROLE_ARN },
      largeDataS3Uri: 's3://b/l',
    });
  });

  it('should keep the audio flag it was given when it builds the configuration', () => {
    // Arrange
    const config = createLoggingConfig({
      dataTypes: { text: true, image: false, embedding: false, video: false, audio: true },
    });
    const values = toFormValues(config, ROLE_NAME);

    // Act
    const saved = toInvocationLogging(values, null);

    // Assert
    expect(saved).toEqual(config);
    expect(isSameForm(values, toFormValues(saved, ROLE_NAME))).toBe(true);
  });

  it('should ask for a log group and a role only when CloudWatch Logs is a destination', () => {
    // Arrange
    const values = {
      ...toFormValues(null, ROLE_NAME),
      enabled: true,
      destination: 'both' as const,
      s3Uri: 's3://lc-logs',
      serviceRole: { mode: 'existing' as const, roleArn: null },
      largeDataS3Uri: 'not-a-uri',
    };

    // Act
    const errors = validateLoggingForm(values);

    // Assert
    expect(errors).toEqual({
      s3Uri: null,
      logGroupName: 'Choose a log group.',
      serviceRole: 'Choose a service role.',
      largeDataS3Uri: 'Enter an S3 URI such as s3://bucket/prefix.',
    });
    expect(validateLoggingForm({ ...values, destination: 's3' })).toEqual({
      s3Uri: null,
      logGroupName: null,
      serviceRole: null,
      largeDataS3Uri: null,
    });
  });

  it('should send both destinations and an empty large data location as null', () => {
    // Arrange
    const values = {
      ...toFormValues(null, ROLE_NAME),
      enabled: true,
      destination: 'both' as const,
      s3Uri: 's3://lc-logs/invocations',
      logGroupName: LOG_GROUP_NAME,
    };

    // Act
    const saved = toInvocationLogging(values, ROLE_ARN);

    // Assert
    expect(saved).toEqual({
      s3Uri: 's3://lc-logs/invocations',
      cloudWatch: { logGroupName: LOG_GROUP_NAME, roleArn: ROLE_ARN, largeDataS3Uri: null },
      dataTypes: { text: true, image: true, embedding: true, video: true, audio: false },
    });
  });
});
