import {
  CloudWatchClient,
  DeleteAlarmMuteRuleCommand,
  GetAlarmMuteRuleCommand,
  ListAlarmMuteRulesCommand,
  PutAlarmMuteRuleCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMuteRulesService, muteRuleNameFromArn } from './mute-rules-service.js';

const RULE_NAME = 'nightly-backup';
const RULE_ARN = `arn:aws:cloudwatch:us-east-1:000000000000:alarm-mute-rule:${RULE_NAME}`;
const UPDATED = new Date('2026-12-18T08:00:00.000Z');

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createMuteRulesService(() => new CloudWatchClient({ region: 'us-east-1' }));

function notFound(): Error {
  const error = new Error('UnknownError');
  error.name = 'ResourceNotFoundException';
  return error;
}

const storedRule = {
  Name: RULE_NAME,
  AlarmMuteRuleArn: RULE_ARN,
  Rule: { Schedule: { Expression: 'cron(0 2 * * *)', Duration: 'PT2H', Timezone: 'UTC' } },
  MuteTargets: { AlarmNames: ['orders-latency'] },
  Status: 'ACTIVE' as const,
  MuteType: 'recurring',
  LastUpdatedTimestamp: UPDATED,
};

describe('mute rules service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  it('should take the name from the ARN', () => {
    expect(muteRuleNameFromArn(RULE_ARN)).toBe(RULE_NAME);
  });

  it('should list rules by name with their status and type', async () => {
    // Arrange
    cloudwatchMock.on(ListAlarmMuteRulesCommand).resolves({
      AlarmMuteRuleSummaries: [
        { AlarmMuteRuleArn: RULE_ARN, Status: 'ACTIVE', MuteType: 'recurring' },
        { AlarmMuteRuleArn: `${RULE_ARN.replace(RULE_NAME, 'deploy')}`, Status: 'SCHEDULED' },
      ],
    });

    // Act
    const rules = await service.listMuteRules();

    // Assert
    expect(rules.map((rule) => [rule.name, rule.status])).toEqual([
      ['deploy', 'SCHEDULED'],
      [RULE_NAME, 'ACTIVE'],
    ]);
  });

  it('should answer a plain 404 for a missing rule', async () => {
    cloudwatchMock.on(GetAlarmMuteRuleCommand).rejects(notFound());

    await expect(service.getMuteRule('missing')).rejects.toMatchObject({
      message: 'The mute rule missing does not exist.',
      $metadata: { httpStatusCode: 404 },
    });
  });

  it('should create a rule with its schedule, targets and dates', async () => {
    // Arrange
    cloudwatchMock.on(GetAlarmMuteRuleCommand).rejectsOnce(notFound()).resolves(storedRule);
    cloudwatchMock.on(PutAlarmMuteRuleCommand).resolves({});

    // Act
    const rule = await service.createMuteRule({
      name: RULE_NAME,
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      alarmNames: ['orders-latency'],
      startDate: '2026-12-20T00:00:00Z',
    });

    // Assert
    expect(rule).toMatchObject({
      name: RULE_NAME,
      timezone: 'UTC',
      alarmNames: ['orders-latency'],
    });
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)[0]?.args[0].input).toEqual({
      Name: RULE_NAME,
      Rule: { Schedule: { Expression: 'cron(0 2 * * *)', Duration: 'PT2H' } },
      MuteTargets: { AlarmNames: ['orders-latency'] },
      StartDate: new Date('2026-12-20T00:00:00Z'),
    });
  });

  it('should answer 409 instead of overwriting a rule of the same name', async () => {
    cloudwatchMock.on(GetAlarmMuteRuleCommand).resolves(storedRule);

    await expect(
      service.createMuteRule({
        name: RULE_NAME,
        expression: 'at(2026-12-24T18:00)',
        duration: 'P2D',
        alarmNames: [],
      }),
    ).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)).toHaveLength(0);
  });

  it('should keep an alarm and a schedule that were changed since the page loaded', async () => {
    // Arrange: one alarm was taken out and another one added, and the rule got an end
    const expireDate = new Date('2027-01-01T00:00:00Z');
    cloudwatchMock.on(GetAlarmMuteRuleCommand).resolves({
      ...storedRule,
      MuteTargets: { AlarmNames: ['orders-latency', 'payments'] },
      ExpireDate: expireDate,
    });
    cloudwatchMock.on(PutAlarmMuteRuleCommand).resolves({});
    const loaded = {
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'UTC',
      alarmNames: ['orders-latency', 'orders-errors'],
    };

    // Act
    await service.updateMuteRule(
      RULE_NAME,
      { ...loaded, description: 'Mine', alarmNames: [...loaded.alarmNames, 'stock'] },
      loaded,
    );

    // Assert
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)[0]?.args[0].input).toEqual({
      Name: RULE_NAME,
      Description: 'Mine',
      Rule: { Schedule: { Expression: 'cron(0 2 * * *)', Duration: 'PT2H', Timezone: 'UTC' } },
      MuteTargets: { AlarmNames: ['orders-latency', 'payments', 'stock'] },
      ExpireDate: expireDate,
    });
  });

  it.each([
    [
      'another hour',
      { expression: 'cron(0 8 * * *)' },
      'the time zone was changed elsewhere',
      {
        Rule: {
          Schedule: { Expression: 'cron(0 2 * * *)', Duration: 'PT2H', Timezone: 'Europe/Athens' },
        },
      },
    ],
    [
      'an end',
      { expireDate: '2027-01-10T00:00:00.000Z' },
      'a start was set elsewhere',
      { StartDate: new Date('2027-01-20T00:00:00Z') },
    ],
    [
      'no more alarm of its own',
      { alarmNames: ['stock'] },
      'the other one was removed elsewhere',
      { MuteTargets: { AlarmNames: ['orders-latency'] } },
    ],
  ])('should refuse %s when %s', async (_edit, edit, _case, elsewhere) => {
    // Arrange
    cloudwatchMock.on(GetAlarmMuteRuleCommand).resolves({ ...storedRule, ...elsewhere });
    const loaded = {
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'UTC',
      alarmNames: 'alarmNames' in edit ? ['orders-latency', 'stock'] : ['orders-latency'],
    };

    // Act
    const save = service.updateMuteRule(RULE_NAME, { ...loaded, ...edit }, loaded);

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)).toHaveLength(0);
  });

  it('should not make a rule a one-time rule when it got a date meanwhile', async () => {
    // Arrange
    cloudwatchMock
      .on(GetAlarmMuteRuleCommand)
      .resolves({ ...storedRule, StartDate: new Date('2027-01-01T00:00:00Z') });
    cloudwatchMock.on(PutAlarmMuteRuleCommand).resolves({});
    const loaded = {
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'UTC',
      alarmNames: ['orders-latency'],
    };

    const save = (opened: typeof loaded & { startDate?: string }) =>
      service.updateMuteRule(RULE_NAME, { ...loaded, expression: 'at(2027-06-01T18:30)' }, opened);

    // Act
    const refused = save(loaded);

    // Assert: a one-time rule has no dates, so the date that the page now shows goes
    await expect(refused).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)).toHaveLength(0);
    await save({ ...loaded, startDate: '2027-01-01T00:00:00.000Z' });
    const input = cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)[0]?.args[0].input;
    expect(input?.Rule?.Schedule?.Expression).toBe('at(2027-06-01T18:30)');
    expect(input?.StartDate).toBeUndefined();
  });

  it('should refuse a date for a rule that became a one-time rule meanwhile', async () => {
    // Arrange
    cloudwatchMock.on(GetAlarmMuteRuleCommand).resolves({
      ...storedRule,
      Rule: { Schedule: { Expression: 'at(2027-06-01T18:30)', Duration: 'PT2H', Timezone: 'UTC' } },
    });
    const loaded = {
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'UTC',
      alarmNames: ['orders-latency'],
    };

    // Act
    const save = service.updateMuteRule(
      RULE_NAME,
      { ...loaded, startDate: '2027-01-01T00:00:00.000Z' },
      loaded,
    );

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)).toHaveLength(0);
  });

  it('should edit a rule by sending every setting, which clears the ones left out', async () => {
    // Arrange
    cloudwatchMock.on(GetAlarmMuteRuleCommand).resolves(storedRule);
    cloudwatchMock.on(PutAlarmMuteRuleCommand).resolves({});

    // Act
    await service.updateMuteRule(RULE_NAME, {
      expression: 'at(2026-12-24T18:00)',
      duration: 'P1D',
      timezone: 'Europe/Athens',
      alarmNames: ['orders-errors'],
    });

    // Assert
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)[0]?.args[0].input).toEqual({
      Name: RULE_NAME,
      Rule: {
        Schedule: {
          Expression: 'at(2026-12-24T18:00)',
          Duration: 'P1D',
          Timezone: 'Europe/Athens',
        },
      },
      MuteTargets: { AlarmNames: ['orders-errors'] },
    });
  });

  it('should not create a rule when editing one that does not exist', async () => {
    // Arrange
    cloudwatchMock.on(GetAlarmMuteRuleCommand).rejects(notFound());

    // Act
    const editing = service.updateMuteRule('missing', {
      expression: 'cron(0 2 * * *)',
      duration: 'PT1H',
      alarmNames: [],
    });

    // Assert
    await expect(editing).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(cloudwatchMock.commandCalls(PutAlarmMuteRuleCommand)).toHaveLength(0);
  });

  it('should delete an existing rule and refuse a missing one', async () => {
    // Arrange
    cloudwatchMock
      .on(GetAlarmMuteRuleCommand, { AlarmMuteRuleName: RULE_NAME })
      .resolves(storedRule)
      .on(GetAlarmMuteRuleCommand, { AlarmMuteRuleName: 'missing' })
      .rejects(notFound());
    cloudwatchMock.on(DeleteAlarmMuteRuleCommand).resolves({});

    // Act
    await service.deleteMuteRule(RULE_NAME);
    const deletingMissing = service.deleteMuteRule('missing');

    // Assert
    await expect(deletingMissing).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(cloudwatchMock.commandCalls(DeleteAlarmMuteRuleCommand)).toHaveLength(1);
  });

  it('should list the alarms that active rules mute, with the rules', async () => {
    // Arrange
    cloudwatchMock
      .on(ListAlarmMuteRulesCommand)
      .resolves({ AlarmMuteRuleSummaries: [{ AlarmMuteRuleArn: RULE_ARN, Status: 'ACTIVE' }] });
    cloudwatchMock.on(GetAlarmMuteRuleCommand).resolves(storedRule);

    // Act
    const muted = await service.listMutedAlarms();

    // Assert
    expect(muted).toEqual([{ alarmName: 'orders-latency', muteRuleNames: [RULE_NAME] }]);
    expect(cloudwatchMock.commandCalls(ListAlarmMuteRulesCommand)[0]?.args[0].input).toEqual({
      Statuses: ['ACTIVE'],
    });
  });
});
