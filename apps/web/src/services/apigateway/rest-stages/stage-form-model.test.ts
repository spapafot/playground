import { describe, expect, it } from 'vitest';

import { createAccount, createRestStageDetail } from './rest-stages-test-data';
import {
  buildStageSettings,
  percentError,
  toStageFormValues,
  validateCreateStage,
  validateStageForm,
  validateVariableRows,
} from './stage-form-model';

describe('validateVariableRows', () => {
  it('should refuse a repeated name, an empty value and a name with a hyphen', () => {
    // Act
    const errors = validateVariableRows([
      { name: 'color', value: 'blue' },
      { name: 'color', value: '' },
      { name: 'my-size', value: 'large' },
    ]);

    // Assert
    expect(errors).toEqual([
      { name: undefined, value: undefined },
      { name: 'The variable color is already defined.', value: 'Enter a value.' },
      {
        name: 'Variable names can contain only letters, numbers and underscores.',
        value: undefined,
      },
    ]);
  });
});

describe('stage settings form', () => {
  it('should take the stage limits over the account limits', () => {
    // Arrange
    const stage = createRestStageDetail({
      throttling: { enabled: true, rateLimit: 20, burstLimit: null },
    });

    // Act
    const values = toStageFormValues(stage, createAccount());

    // Assert
    expect(values.rateLimit).toBe('20');
    expect(values.burstLimit).toBe('5000');
  });

  it('should refuse data tracing without a log role and a burst with decimals', () => {
    // Arrange
    const values = {
      ...toStageFormValues(createRestStageDetail(), createAccount()),
      dataTrace: true,
      burstLimit: '2.5',
    };

    // Act
    const errors = validateStageForm(values, false);

    // Assert
    expect(errors).toEqual({
      dataTrace: 'Set a CloudWatch Logs role in Settings to turn on data tracing.',
      burstLimit: 'Enter a whole number of requests, 0 or more.',
    });
  });

  it('should refuse an access log format without a request ID', () => {
    // Arrange
    const values = {
      ...toStageFormValues(createRestStageDetail(), createAccount()),
      accessLogEnabled: true,
      accessLogDestinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:access',
      accessLogFormat: '$context.status',
    };

    // Act
    const errors = validateStageForm(values, true);

    // Assert
    expect(errors).toEqual({
      accessLogFormat: 'The format must include $context.requestId or $context.extendedRequestId.',
    });
  });

  it('should send no access log settings once access logging is off', () => {
    // Arrange
    const stage = createRestStageDetail({
      accessLog: { destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:a', format: 'x' },
    });
    const values = {
      ...toStageFormValues(stage, createAccount()),
      accessLogEnabled: false,
      clientCertificateId: 'cert1',
    };

    // Act
    const input = buildStageSettings(values);

    // Assert
    expect(input.accessLog).toBeNull();
    expect(input.clientCertificateId).toBe('cert1');
  });
});

describe('percentError', () => {
  it('should accept decimals from 0 to 100 only', () => {
    expect(percentError('12.5')).toBeUndefined();
    expect(percentError('0')).toBeUndefined();
    expect(percentError('100.1')).toBe('Enter a percentage from 0 to 100.');
    expect(percentError('-1')).toBe('Enter a percentage from 0 to 100.');
    expect(percentError('')).toBe('Enter a percentage from 0 to 100.');
  });
});

describe('validateCreateStage', () => {
  it('should ask for a deployment', () => {
    // Act
    const errors = validateCreateStage(
      { stageName: 'beta', description: '', deploymentId: null },
      [],
    );

    // Assert
    expect(errors).toEqual({ deploymentId: 'Choose a deployment.' });
  });
});
