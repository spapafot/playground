import { describe, expect, it } from 'vitest';

import {
  formatTriggerVersion,
  functionNameFromArn,
  isVersionAvailable,
  toTriggerRows,
} from './lambda-trigger-options';

const ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-prov-fn';

describe('toTriggerRows', () => {
  it('should merge the two pre token generation members and sort by the console order', () => {
    // Act
    const rows = toTriggerRows([
      { trigger: 'UserMigration', lambdaArn: ARN, lambdaVersion: null },
      { trigger: 'PreTokenGenerationConfig', lambdaArn: ARN, lambdaVersion: 'V3_0' },
      { trigger: 'PreTokenGeneration', lambdaArn: ARN, lambdaVersion: null },
      { trigger: 'PreSignUp', lambdaArn: ARN, lambdaVersion: null },
    ]);

    // Assert
    expect(rows.map((row) => [row.trigger, row.lambdaVersion])).toEqual([
      ['PreSignUp', null],
      ['PreTokenGeneration', 'V3_0'],
      ['UserMigration', null],
    ]);
  });

  it('should leave out LambdaConfig members it does not know', () => {
    // Act
    const rows = toTriggerRows([
      { trigger: 'InboundFederation', lambdaArn: ARN, lambdaVersion: 'V1_0' },
    ]);

    // Assert
    expect(rows).toEqual([]);
  });
});

describe('formatTriggerVersion', () => {
  it('should name the pre token generation versions and show a sender version as stored', () => {
    // Act and Assert
    expect(
      formatTriggerVersion({
        trigger: 'PreTokenGeneration',
        label: 'Pre token generation',
        lambdaArn: ARN,
        lambdaVersion: 'V1_0',
      }),
    ).toBe('Basic features');
    expect(
      formatTriggerVersion({
        trigger: 'CustomEmailSender',
        label: 'Custom email sender',
        lambdaArn: ARN,
        lambdaVersion: 'V1_0',
      }),
    ).toBe('V1_0');
    expect(
      formatTriggerVersion({
        trigger: 'PreSignUp',
        label: 'Pre sign-up',
        lambdaArn: ARN,
        lambdaVersion: null,
      }),
    ).toBe('-');
  });
});

describe('isVersionAvailable', () => {
  it('should offer only V1_0 on the Lite plan', () => {
    // Act and Assert
    expect(isVersionAvailable('V1_0', 'LITE')).toBe(true);
    expect(isVersionAvailable('V2_0', 'LITE')).toBe(false);
    expect(isVersionAvailable('V3_0', 'ESSENTIALS')).toBe(true);
  });
});

describe('functionNameFromArn', () => {
  it('should read the function name from an ARN with or without a qualifier', () => {
    // Act and Assert
    expect(functionNameFromArn(ARN)).toBe('lc-cog-prov-fn');
    expect(functionNameFromArn(`${ARN}:live`)).toBe('lc-cog-prov-fn');
    expect(functionNameFromArn('not-an-arn')).toBe('not-an-arn');
  });
});
