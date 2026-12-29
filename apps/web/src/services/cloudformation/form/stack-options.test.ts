import { describe, expect, it } from 'vitest';

import { stackDetail, templateSummary } from '../cloudformation-test-data';
import {
  changedPolicy,
  NEW_STACK_OPTIONS,
  reapplyOptions,
  toSettings,
  toStackOptions,
  validateOptions,
} from './stack-options';

const ALARM_ARN = 'arn:aws:cloudwatch:us-east-1:000000000000:alarm:errors';
const COMPOSITE_ARN = 'arn:aws:cloudwatch:us-east-1:000000000000:alarm:all-errors';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:operations';
const POLICY = '{"Statement":[]}';
const STACK = stackDetail('shop', {
  tags: { team: 'web' },
  roleArn: 'arn:aws:iam::000000000000:role/deployer',
  notificationArns: [TOPIC_ARN],
  rollbackConfiguration: {
    monitoringTimeInMinutes: 5,
    triggers: [{ arn: COMPOSITE_ARN, type: 'AWS::CloudWatch::CompositeAlarm' }],
  },
});

describe('toSettings', () => {
  it('should send what the stack has again, with the type of each alarm', () => {
    const options = toStackOptions(STACK, null);

    expect(
      toSettings(
        { ...options, alarmArns: [COMPOSITE_ARN, ` ${ALARM_ARN} `, ''] },
        templateSummary(),
        STACK,
      ),
    ).toEqual({
      tags: { team: 'web' },
      capabilities: [],
      notificationArns: [TOPIC_ARN],
      rollbackConfiguration: {
        monitoringTimeInMinutes: 5,
        triggers: [
          { arn: COMPOSITE_ARN, type: 'AWS::CloudWatch::CompositeAlarm' },
          { arn: ALARM_ARN, type: 'AWS::CloudWatch::Alarm' },
        ],
      },
      disableRollback: false,
    });
  });

  it('should send a role only when the user chose one', () => {
    const options = { ...toStackOptions(STACK, null), roleArn: 'arn:role' };

    expect(toSettings(options, templateSummary()).roleArn).toBeUndefined();
    expect(toSettings({ ...options, changesRole: true }, templateSummary()).roleArn).toBe(
      'arn:role',
    );
  });

  it('should send only capabilities that the template needs', () => {
    const summary = templateSummary({ capabilities: ['CAPABILITY_IAM'] });
    const acknowledged = ['CAPABILITY_IAM', 'CAPABILITY_AUTO_EXPAND'];

    expect(toSettings({ ...NEW_STACK_OPTIONS, acknowledged }, summary).capabilities).toEqual([
      'CAPABILITY_IAM',
    ]);
  });
});

describe('toStackOptions', () => {
  it('should disable the rollback for a stack that failed without one', () => {
    expect(toStackOptions({ ...STACK, status: 'UPDATE_FAILED' }, null).disableRollback).toBe(true);
    expect(toStackOptions(STACK, null).disableRollback).toBe(false);
  });
});

describe('validateOptions', () => {
  const summary = templateSummary({ capabilities: ['CAPABILITY_IAM'] });
  const accepted = { ...NEW_STACK_OPTIONS, acknowledged: ['CAPABILITY_IAM'] };

  it('should accept the options of a new stack once the capabilities are accepted', () => {
    expect(validateOptions(accepted, summary, null)).toEqual({});
    expect(validateOptions(NEW_STACK_OPTIONS, summary, null)).toEqual({
      capabilities: 'Select every checkbox to continue.',
    });
  });

  it.each([
    ['monitoringTime', { monitoringTime: '181' }, 'from 0 to 180'],
    ['monitoringTime', { monitoringTime: '1.5' }, 'whole number'],
    ['timeout', { timeout: '0' }, '1 or more'],
    ['alarmArns', { alarmArns: [TOPIC_ARN] }, 'is not the ARN of a CloudWatch alarm'],
    ['alarmArns', { alarmArns: [ALARM_ARN, ALARM_ARN] }, 'only once'],
    ['topicArns', { topicArns: [TOPIC_ARN, TOPIC_ARN] }, 'only once'],
    ['stackPolicy', { policySource: 'text' as const }, 'Enter a stack policy.'],
    ['stackPolicy', { policySource: 'file' as const }, 'Choose a file'],
  ])('should find a wrong %s', (field, change, message) => {
    const errors = validateOptions({ ...accepted, ...change }, summary, null);

    expect(Object.keys(errors)).toEqual([field]);
    expect(errors[field as keyof typeof errors]).toContain(message);
  });

  it('should find a stack policy that is no JSON', () => {
    const options = { ...accepted, policySource: 'text' as const, stackPolicy: '{' };

    expect(validateOptions(options, summary, null).stackPolicy).toBeTruthy();
  });

  it('should ask for a role once the user changes the one of a stack', () => {
    const options = { ...toStackOptions(STACK, null), acknowledged: ['CAPABILITY_IAM'] };
    const changed = { ...options, changesRole: true };

    expect(validateOptions(options, summary, STACK)).toEqual({});
    expect(validateOptions(changed, summary, STACK).role).toContain('Choose a role');
    expect(validateOptions({ ...changed, roleArn: 'arn:role' }, summary, STACK)).toEqual({});
  });
});

describe('changedPolicy', () => {
  const options = { ...NEW_STACK_OPTIONS, policySource: 'text' as const };

  it('should send only a policy that differs from the stored one', () => {
    expect(
      changedPolicy({ ...options, stackPolicy: '{ "Statement": [] }' }, POLICY),
    ).toBeUndefined();
    expect(changedPolicy({ ...options, stackPolicy: POLICY }, null)).toBe(POLICY);
    expect(changedPolicy({ ...NEW_STACK_OPTIONS, stackPolicy: POLICY }, null)).toBeUndefined();
  });

  it('should take the policy from the source that the user chose', () => {
    const policyFile = { file: new File([POLICY], 'policy.json'), text: POLICY };
    const both = { ...options, stackPolicy: '{"Statement":[{}]}', policyFile };

    expect(changedPolicy(both, null)).toBe('{"Statement":[{}]}');
    expect(changedPolicy({ ...both, policySource: 'file' }, null)).toBe(POLICY);
    expect(changedPolicy({ ...both, policySource: 'keep' }, null)).toBeUndefined();
  });
});

describe('reapplyOptions', () => {
  it('should keep the changes of the user and take over those made elsewhere', () => {
    const opened = toStackOptions(STACK, null);
    const edited = {
      ...opened,
      monitoringTime: '10',
      tags: [...opened.tags, ...toStackOptions({ ...STACK, tags: { cost: 'shop' } }, null).tags],
    };
    const reopened = toStackOptions(
      { ...STACK, status: 'UPDATE_FAILED', tags: { team: 'orders' }, notificationArns: [] },
      null,
    );

    const result = reapplyOptions(opened, edited, reopened);

    expect(result.monitoringTime).toBe('10');
    expect(result.topicArns).toEqual([]);
    expect(result.disableRollback).toBe(true);
    expect(result.tags.map(({ key, value }) => [key, value])).toEqual([
      ['team', 'orders'],
      ['cost', 'shop'],
    ]);
  });
});
