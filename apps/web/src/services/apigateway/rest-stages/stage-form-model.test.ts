import { describe, expect, it } from 'vitest';

import { createAccount, createRestStageDetail } from './rest-stages-test-data';
import {
  percentError,
  stageSettingsChanges,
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
});

describe('stageSettingsChanges', () => {
  const stage = createRestStageDetail({
    accessLog: { destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:a', format: 'x' },
  });
  const opened = toStageFormValues(stage, createAccount());

  it('should answer null when nothing changed', () => {
    expect(stageSettingsChanges(opened, { ...opened }, stage)).toBeNull();
  });

  it('should turn access logging off with null', () => {
    // Act
    const changes = stageSettingsChanges(
      opened,
      { ...opened, accessLogEnabled: false, clientCertificateId: 'cert1' },
      stage,
    );

    // Assert
    expect(changes).toEqual({ accessLog: null, clientCertificateId: 'cert1' });
  });

  it('should name only the changed parts of a group', () => {
    // Act
    const changes = stageSettingsChanges(
      opened,
      { ...opened, burstLimit: '10', detailedMetrics: true, accessLogFormat: 'y' },
      stage,
    );

    // Assert
    expect(changes).toEqual({
      logging: { detailedMetrics: true },
      throttling: { burstLimit: 10 },
      accessLog: { format: 'y' },
      loaded: { throttling: true, accessLog: true },
    });
  });

  it('should name a whole group that is off in the stored stage by now', () => {
    // Act
    const changes = stageSettingsChanges(
      opened,
      { ...opened, burstLimit: '10', accessLogFormat: 'y' },
      { throttling: { enabled: false, rateLimit: null, burstLimit: null }, accessLog: null },
    );

    // Assert
    expect(changes).toEqual({
      throttling: { rateLimit: 10000, burstLimit: 10 },
      accessLog: { destinationArn: stage.accessLog?.destinationArn, format: 'y' },
      loaded: { throttling: false, accessLog: false },
    });
  });

  it('should send both limits when throttling is turned on again', () => {
    // Act
    const changes = stageSettingsChanges({ ...opened, throttlingEnabled: false }, opened, {
      ...stage,
      throttling: { enabled: false, rateLimit: null, burstLimit: null },
    });

    // Assert
    expect(changes).toEqual({
      throttling: { rateLimit: 10000, burstLimit: 5000 },
      loaded: { throttling: false },
    });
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
