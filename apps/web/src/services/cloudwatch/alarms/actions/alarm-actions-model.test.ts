import { describe, expect, it } from 'vitest';

import {
  actionTypeLabel,
  describeActionTarget,
  toActionArn,
  toActionDraft,
} from './alarm-actions-model';

const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:alerts';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:on-alarm';
const POLICY_ARN =
  'arn:aws:autoscaling:us-east-1:000000000000:scalingPolicy:1a2b:autoScalingGroupName/web:policyName/scale-out';
const SWF_STOP_ARN =
  'arn:aws:swf:us-east-1:000000000000:action/actions/AWS_EC2.InstanceId.Stop/1.0';
const OPS_ITEM_ARN = 'arn:aws:ssm:us-east-1:000000000000:opsitem:2#CATEGORY=Performance';
const INCIDENT_PLAN_ARN = 'arn:aws:ssm-incidents::000000000000:response-plan/outage';

describe('alarm actions model', () => {
  it.each([
    [TOPIC_ARN, 'Notification', 'topic names', 'alerts topic'],
    [FUNCTION_ARN, 'Lambda action', 'the function name', 'on-alarm'],
    [POLICY_ARN, 'Auto Scaling action', 'the policy name', 'scale-out'],
    ['arn:aws:automate:us-east-1:ec2:recover', 'EC2 action', 'the action', 'Recover this instance'],
    [SWF_STOP_ARN, 'EC2 action', 'the older action form', 'Stop this instance'],
    [
      OPS_ITEM_ARN,
      'Systems Manager action',
      'the severity and category',
      'Create an OpsItem with severity 2 and category Performance',
    ],
    [INCIDENT_PLAN_ARN, 'Incident Manager action', 'the ARN', INCIDENT_PLAN_ARN],
  ])('should describe %s as a %s with %s', (arn, typeLabel, _what, target) => {
    const topics = new Map([[TOPIC_ARN, 'alerts topic']]);

    expect(actionTypeLabel(arn)).toBe(typeLabel);
    expect(describeActionTarget(arn, { topics })).toBe(target);
  });

  it('should read an action back into the draft that builds it again', () => {
    for (const arn of [TOPIC_ARN, FUNCTION_ARN, POLICY_ARN, OPS_ITEM_ARN]) {
      const draft = toActionDraft('OK', arn);

      expect(draft?.state).toBe('OK');
      expect(draft && toActionArn(draft)).toBe(arn);
    }
    expect(toActionDraft('ALARM', SWF_STOP_ARN)).toMatchObject({ kind: 'ec2', ec2Action: 'stop' });
    expect(toActionDraft('ALARM', INCIDENT_PLAN_ARN)).toBeNull();
  });
});
