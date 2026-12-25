import { describe, expect, it } from 'vitest';

import { createRuleDetail, createSqsTarget } from '../eventbridge-test-data';
import { createEmptyTarget } from './rule-target-model';
import {
  buildCreateRuleInput,
  buildRuleInput,
  buildScheduleExpression,
  createDefaultValues,
  isStepValid,
  parseScheduleExpression,
  reapplyRuleEdits,
  type RuleWizardValues,
  STEP_INDEX,
  validatePattern,
  validateRuleDetail,
  validateSchedule,
  valuesFromRule,
} from './rule-wizard-model';

const SAMPLE_CONTEXT = {
  id: 'event-1',
  accountId: '000000000000',
  region: 'us-east-1',
  time: '2026-11-14T08:00:00Z',
};
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const FIFO_QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders.fifo';
const DEFAULT_DELIVERY = { maximumRetryAttempts: 185, maximumEventAgeInSeconds: 86_400 };

function createValues(changes: Partial<RuleWizardValues> = {}): RuleWizardValues {
  return { ...createDefaultValues('default', SAMPLE_CONTEXT), ...changes };
}

describe('createDefaultValues', () => {
  it('should prefill the sample event envelope with the account, region, ID and time', () => {
    // Act
    const values = createDefaultValues('orders-bus', SAMPLE_CONTEXT);

    // Assert
    expect(values.eventBusName).toBe('orders-bus');
    expect(JSON.parse(values.sampleEvent)).toEqual({
      version: '0',
      id: 'event-1',
      'detail-type': 'MyDetailType',
      source: 'my.application',
      account: '000000000000',
      time: '2026-11-14T08:00:00Z',
      region: 'us-east-1',
      resources: [],
      detail: {},
    });
    expect(JSON.parse(values.eventPattern)).toEqual({ source: ['my.application'] });
  });
});

describe('buildScheduleExpression', () => {
  it('should use the singular unit when the rate is 1', () => {
    // Arrange
    const values = createValues({ scheduleMode: 'rate', rateValue: '1', rateUnit: 'hours' });

    // Act
    const expression = buildScheduleExpression(values);

    // Assert
    expect(expression).toBe('rate(1 hour)');
  });

  it('should join the six cron fields', () => {
    // Arrange
    const values = createValues({ scheduleMode: 'cron' });

    // Act
    const expression = buildScheduleExpression(values);

    // Assert
    expect(expression).toBe('cron(0 12 * * ? *)');
  });
});

describe('parseScheduleExpression', () => {
  it('should read a rate expression back into a value and unit', () => {
    // Act
    const parsed = parseScheduleExpression('rate(1 day)');

    // Assert
    expect(parsed).toMatchObject({ scheduleMode: 'rate', rateValue: '1', rateUnit: 'days' });
  });

  it('should read a cron expression back into its six fields', () => {
    // Act
    const parsed = parseScheduleExpression('cron(15 10 ? * MON-FRI *)');

    // Assert
    expect(parsed.scheduleMode).toBe('cron');
    expect(parsed.cron).toEqual({
      minutes: '15',
      hours: '10',
      dayOfMonth: '?',
      month: '*',
      dayOfWeek: 'MON-FRI',
      year: '*',
    });
  });
});

describe('validation', () => {
  it('should reject rule names with characters outside the allowed set', () => {
    // Act
    const errors = validateRuleDetail(createValues({ name: 'orders rule' }));

    // Assert
    expect(errors.name).toMatch(/Rule names can have 1 to 64 characters/);
  });

  it('should reject an empty JSON object as event pattern', () => {
    // Act
    const errors = validatePattern(createValues({ eventPattern: '{}' }));

    // Assert
    expect(errors.eventPattern).toBe('The pattern must be a JSON object with at least one field.');
  });

  it('should reject a sample event that is not a JSON object', () => {
    // Act
    const errors = validatePattern(createValues({ sampleEvent: '[1, 2]' }));

    // Assert
    expect(errors.sampleEvent).toBe('The sample event must be a JSON object.');
  });

  it('should require exactly one question mark between the two day fields', () => {
    // Arrange
    const values = createValues({
      scheduleMode: 'cron',
      cron: {
        minutes: '0',
        hours: '12',
        dayOfMonth: '*',
        month: '*',
        dayOfWeek: '*',
        year: '*',
      },
    });

    // Act
    const errors = validateSchedule(values);

    // Assert
    expect(errors.cron).toBe('Exactly one of Day of month and Day of the week must be ?.');
  });

  it('should treat the targets step as invalid while a target has no type', () => {
    // Act
    const isValid = isStepValid(STEP_INDEX.targets, createValues());

    // Assert
    expect(isValid).toBe(false);
  });
});

describe('buildCreateRuleInput', () => {
  it('should send a compact pattern, the state and the targets without empty tags', () => {
    // Arrange
    const values = createValues({
      name: ' orders-created ',
      enabled: false,
      targets: [{ ...createEmptyTarget(), kind: 'sqs', arn: QUEUE_ARN }],
    });

    // Act
    const input = buildCreateRuleInput(values);

    // Assert
    expect(input).toEqual({
      name: 'orders-created',
      state: 'DISABLED',
      eventPattern: '{"source":["my.application"]}',
      targets: [{ arn: QUEUE_ARN, ...DEFAULT_DELIVERY }],
    });
  });

  it('should send a schedule expression and the FIFO message group ID', () => {
    // Arrange
    const values = createValues({
      name: 'nightly',
      ruleKind: 'schedule',
      rateValue: '10',
      targets: [
        { ...createEmptyTarget(), kind: 'sqs', arn: FIFO_QUEUE_ARN, messageGroupId: 'group-1' },
      ],
      tags: [{ key: 'team', value: 'checkout' }],
    });

    // Act
    const input = buildCreateRuleInput(values);

    // Assert
    expect(input).toEqual({
      name: 'nightly',
      state: 'ENABLED',
      scheduleExpression: 'rate(10 minutes)',
      targets: [{ arn: FIFO_QUEUE_ARN, sqsMessageGroupId: 'group-1', ...DEFAULT_DELIVERY }],
      tags: { team: 'checkout' },
    });
  });
});

describe('valuesFromRule', () => {
  it('should keep target IDs and tags so an update replaces them in place', () => {
    // Arrange
    const rule = createRuleDetail({
      description: 'Order events',
      state: 'DISABLED',
      tags: { team: 'checkout' },
    });

    // Act
    const values = valuesFromRule(rule, SAMPLE_CONTEXT);
    const input = buildRuleInput(values);

    // Assert
    expect(values.name).toBe('order-created');
    expect(input).toEqual({
      description: 'Order events',
      state: 'DISABLED',
      eventPattern: '{"source":["my.application"]}',
      targets: [{ id: 'Target1', arn: QUEUE_ARN, ...DEFAULT_DELIVERY }],
      tags: { team: 'checkout' },
    });
  });

  it('should open a schedule rule with its parsed schedule', () => {
    // Arrange
    const rule = createRuleDetail({
      type: 'Scheduled',
      eventPattern: null,
      scheduleExpression: 'rate(1 hour)',
    });

    // Act
    const values = valuesFromRule(rule, SAMPLE_CONTEXT);

    // Assert
    expect(values.ruleKind).toBe('schedule');
    expect(buildScheduleExpression(values)).toBe('rate(1 hour)');
  });
});

describe('reapplyRuleEdits', () => {
  const ADDED_ARN = `${QUEUE_ARN}-added`;

  function openRule(targets: ReturnType<typeof createSqsTarget>[]): RuleWizardValues {
    return valuesFromRule(createRuleDetail({ targets }), SAMPLE_CONTEXT);
  }

  function targetArns(values: RuleWizardValues): string[] {
    return values.targets.map(({ arn }) => arn);
  }

  it('should keep a target that the user added next to one that was added elsewhere', () => {
    // Arrange
    const elsewhere = createSqsTarget({ id: 'Target2', arn: `${QUEUE_ARN}-elsewhere` });
    const opened = openRule([createSqsTarget()]);
    const added = { ...createEmptyTarget(), arn: ADDED_ARN };
    const edited = { ...opened, targets: [...opened.targets, added] };

    // Act
    const values = reapplyRuleEdits(opened, edited, openRule([createSqsTarget(), elsewhere]));

    // Assert
    expect(targetArns(values)).toEqual([QUEUE_ARN, elsewhere.arn, ADDED_ARN]);
  });

  it('should fill the blank target of a rule that still has none', () => {
    // Arrange
    const opened = openRule([]);
    const edited = {
      ...opened,
      targets: opened.targets.map((target) => ({ ...target, arn: ADDED_ARN })),
    };

    // Act
    const values = reapplyRuleEdits(opened, edited, openRule([]));

    // Assert
    expect(targetArns(values)).toEqual([ADDED_ARN]);
  });

  it('should show one blank target after the only one was removed elsewhere', () => {
    // Arrange
    const opened = openRule([createSqsTarget()]);

    // Act
    const values = reapplyRuleEdits(opened, { ...opened, description: 'typed' }, openRule([]));

    // Assert
    expect(targetArns(values)).toEqual(['']);
  });
});
