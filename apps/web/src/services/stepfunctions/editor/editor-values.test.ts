import { describe, expect, it } from 'vitest';

import { DEFINITION, stateMachineDetail } from '../stepfunctions-test-data';
import {
  blankValues,
  copyOf,
  editorErrors,
  logGroupNameOf,
  newRoleName,
  toSettings,
  valuesOf,
  withType,
} from './editor-values';

describe('editor values', () => {
  it('should give back the settings of a state machine that was not changed', () => {
    const { name, roleArn, ...rest } = stateMachineDetail('orders', {
      logging: { level: 'OFF', includesExecutionData: true, logGroupName: '/aws/orders' },
      kmsKeyId: 'alias/orders',
    });

    const settings = toSettings(valuesOf({ name, roleArn, ...rest }), roleArn);

    expect(settings).toEqual({
      definition: DEFINITION,
      roleArn,
      logging: rest.logging,
      isTracingEnabled: false,
      kmsKeyId: 'alias/orders',
    });
  });

  it('should keep the name of a copy and of its role within the limits', () => {
    const longName = 'a'.repeat(80);

    expect(copyOf(stateMachineDetail(longName)).name).toHaveLength(80);
    expect(newRoleName(longName, 'a1b2c3d4e')).toMatch(/^StepFunctions-a+-role-a1b2c3d4e$/);
    expect(newRoleName(longName, 'a1b2c3d4e')).toHaveLength(64);
  });

  it('should make names that IAM and CloudWatch take from a name that only the CLI gives', () => {
    const name = 'orders(v1)+é';

    expect(newRoleName(name, 'a1b2c3d4e')).toBe('StepFunctions-orders-v1-+--role-a1b2c3d4e');
    expect(logGroupNameOf({ ...blankValues(), name })).toBe(
      '/aws/vendedlogs/states/orders-v1----Logs',
    );
  });

  it('should change the logging with the type only while it has the default', () => {
    const express = withType(blankValues(), 'EXPRESS');
    const own = withType({ ...blankValues(), logLevel: 'ERROR' }, 'EXPRESS');

    expect(express).toMatchObject({ logLevel: 'ALL', includesExecutionData: true });
    expect(withType(express, 'STANDARD')).toMatchObject({ logLevel: 'OFF' });
    expect(own).toMatchObject({ type: 'EXPRESS', logLevel: 'ERROR' });
  });

  it('should ask for a role ARN, a log group and a key only when they are used', () => {
    const unused = { ...blankValues(), logGroupName: '', kmsKeyId: '' };
    const used = {
      ...unused,
      role: { kind: 'typed', roleArn: 'orders-role' },
      logLevel: 'ALL',
      usesCustomerKey: true,
    } as const;

    expect(editorErrors(unused)).toMatchObject({
      roleArn: undefined,
      logGroupName: undefined,
      kmsKeyId: undefined,
    });
    expect(editorErrors(used)).toMatchObject({
      roleArn: 'Must be a valid role ARN',
      logGroupName: expect.any(String) as string,
      kmsKeyId: expect.any(String) as string,
    });
  });
});
