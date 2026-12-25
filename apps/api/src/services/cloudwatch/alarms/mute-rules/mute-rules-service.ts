import {
  type AlarmMuteRuleStatus,
  type AlarmMuteRuleSummary,
  type CloudWatchClient,
  DeleteAlarmMuteRuleCommand,
  GetAlarmMuteRuleCommand,
  type GetAlarmMuteRuleCommandOutput,
  PutAlarmMuteRuleCommand,
  paginateListAlarmMuteRules,
} from '@aws-sdk/client-cloudwatch';
import { changedSinceOpenedError } from '../../../shared/loaded-state.js';
import { assertNotChangedByBoth, mergeEdit } from '../../../shared/merge-edit.js';
import { alreadyExistsError, notFoundError } from '../../cloudwatch-errors.js';
import { toIsoTime } from '../alarm-summary.js';

export const MAX_LISTED_MUTE_RULES = 1000;
const ARN_NAME_MARKER = ':alarm-mute-rule:';
const NOT_FOUND_ERROR = 'ResourceNotFoundException';
const ACTIVE_STATUS: AlarmMuteRuleStatus = 'ACTIVE';
/** Only a recurring rule has dates. */
const SCHEDULE_FIELDS = ['expression', 'startDate', 'expireDate'] as const;
/** CloudWatch reads a schedule in UTC unless the rule names a time zone. */
const DEFAULT_TIMEZONE = 'UTC';
/** Recurring rules have a cron() expression. */
export const ONE_TIME_EXPRESSION_START = 'at(';

export interface MuteRuleSummary {
  name: string;
  arn: string;
  /** SCHEDULED, ACTIVE or EXPIRED. */
  status: string | null;
  /** recurring or one-time. */
  muteType: string | null;
  expireDate: string | null;
  lastUpdatedTimestamp: string | null;
}

export interface MuteRuleDetail extends MuteRuleSummary {
  description: string | null;
  /** cron(...) or at(...). */
  expression: string;
  /** ISO 8601 duration such as PT4H. */
  duration: string;
  timezone: string;
  alarmNames: string[];
  startDate: string | null;
}

/** Every setting of a mute rule but its name, as the form sends it to create or edit. */
export interface MuteRuleSettings {
  description?: string;
  expression: string;
  duration: string;
  timezone?: string;
  alarmNames: string[];
  /** ISO 8601 instants, minute precision; only recurring rules take them. */
  startDate?: string;
  expireDate?: string;
}

export interface CreateMuteRuleInput extends MuteRuleSettings {
  name: string;
}

/** An alarm whose actions an active mute rule holds back right now. */
export interface MutedAlarm {
  alarmName: string;
  muteRuleNames: string[];
}

/** ListAlarmMuteRules gives the ARN alone; the name is what follows its resource type. */
export function muteRuleNameFromArn(arn: string): string {
  const markerIndex = arn.indexOf(ARN_NAME_MARKER);
  return markerIndex === -1 ? arn : arn.slice(markerIndex + ARN_NAME_MARKER.length);
}

export function toMuteRuleSummary(summary: AlarmMuteRuleSummary): MuteRuleSummary {
  const arn = summary.AlarmMuteRuleArn ?? '';
  return {
    name: muteRuleNameFromArn(arn),
    arn,
    status: summary.Status ?? null,
    muteType: summary.MuteType ?? null,
    expireDate: toIsoTime(summary.ExpireDate),
    lastUpdatedTimestamp: toIsoTime(summary.LastUpdatedTimestamp),
  };
}

export function toMuteRuleDetail(rule: GetAlarmMuteRuleCommandOutput): MuteRuleDetail {
  const arn = rule.AlarmMuteRuleArn ?? '';
  const schedule = rule.Rule?.Schedule;
  return {
    name: rule.Name ?? muteRuleNameFromArn(arn),
    arn,
    status: rule.Status ?? null,
    muteType: rule.MuteType ?? null,
    expireDate: toIsoTime(rule.ExpireDate),
    lastUpdatedTimestamp: toIsoTime(rule.LastUpdatedTimestamp),
    description: rule.Description || null,
    expression: schedule?.Expression ?? '',
    duration: schedule?.Duration ?? '',
    timezone: schedule?.Timezone ?? DEFAULT_TIMEZONE,
    alarmNames: rule.MuteTargets?.AlarmNames ?? [],
    startDate: toIsoTime(rule.StartDate),
  };
}

function toMuteRuleSettings(rule: MuteRuleDetail): MuteRuleSettings {
  return {
    description: rule.description ?? undefined,
    expression: rule.expression,
    duration: rule.duration,
    timezone: rule.timezone,
    alarmNames: rule.alarmNames,
    startDate: rule.startDate ?? undefined,
    expireDate: rule.expireDate ?? undefined,
  };
}

function isOneTime({ expression }: MuteRuleSettings): boolean {
  return expression.startsWith(ONE_TIME_EXPRESSION_START);
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof Error && error.name === NOT_FOUND_ERROR;
}

function toDate(isoDate: string | undefined): Date | undefined {
  return isoDate ? new Date(isoDate) : undefined;
}

export function createMuteRulesService(getClient: () => CloudWatchClient) {
  async function listSummaries(statuses?: AlarmMuteRuleStatus[]): Promise<MuteRuleSummary[]> {
    const rules: MuteRuleSummary[] = [];
    const pages = paginateListAlarmMuteRules(
      { client: getClient(), stopOnSameToken: true },
      { Statuses: statuses },
    );
    for await (const page of pages) {
      rules.push(...(page.AlarmMuteRuleSummaries ?? []).map(toMuteRuleSummary));
      if (rules.length >= MAX_LISTED_MUTE_RULES) break;
    }
    return rules.slice(0, MAX_LISTED_MUTE_RULES);
  }

  async function listMuteRules(): Promise<MuteRuleSummary[]> {
    const rules = await listSummaries();
    return rules.sort((first, second) => first.name.localeCompare(second.name));
  }

  async function findMuteRule(name: string): Promise<MuteRuleDetail | null> {
    try {
      return toMuteRuleDetail(
        await getClient().send(new GetAlarmMuteRuleCommand({ AlarmMuteRuleName: name })),
      );
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  }

  /** The emulator's not-found error has no words of its own, so the message is Playground's. */
  async function getMuteRule(name: string): Promise<MuteRuleDetail> {
    const rule = await findMuteRule(name);
    if (!rule) throw notFoundError(`The mute rule ${name} does not exist.`);
    return rule;
  }

  /** Every setting is sent, so a setting left out (a description, a date) is cleared. */
  async function putMuteRule(name: string, settings: MuteRuleSettings): Promise<void> {
    await getClient().send(
      new PutAlarmMuteRuleCommand({
        Name: name,
        Description: settings.description || undefined,
        Rule: {
          Schedule: {
            Expression: settings.expression,
            Duration: settings.duration,
            Timezone: settings.timezone || undefined,
          },
        },
        MuteTargets: { AlarmNames: settings.alarmNames },
        StartDate: toDate(settings.startDate),
        ExpireDate: toDate(settings.expireDate),
      }),
    );
  }

  /** PutAlarmMuteRule overwrites a rule of the same name, so creating checks first. */
  async function createMuteRule(input: CreateMuteRuleInput): Promise<MuteRuleDetail> {
    if (await findMuteRule(input.name)) {
      throw alreadyExistsError(`A mute rule named ${input.name} already exists.`);
    }
    await putMuteRule(input.name, input);
    return getMuteRule(input.name);
  }

  /**
   * PutAlarmMuteRule would create a missing rule, so editing checks that it exists. With `loaded`,
   * the settings that the form was opened with, only what differs from them changes.
   */
  async function updateMuteRule(
    name: string,
    edited: MuteRuleSettings,
    loaded?: MuteRuleSettings,
  ): Promise<MuteRuleDetail> {
    const current = toMuteRuleSettings(await getMuteRule(name));
    const subject = `The mute rule ${name}`;
    const isOtherType = loaded && isOneTime(loaded) !== isOneTime(edited);
    const groups = isOtherType ? [SCHEDULE_FIELDS] : [];
    assertNotChangedByBoth(subject, { current, edited, loaded }, groups);
    const settings = mergeEdit(current, edited, loaded, { lists: ['alarmNames'], groups });
    // A one-time rule takes no dates, and somebody else can have made it one meanwhile
    const hasDates = Boolean(settings.startDate ?? settings.expireDate);
    if (loaded && isOneTime(settings) && hasDates) throw changedSinceOpenedError(subject);
    await putMuteRule(name, settings);
    return getMuteRule(name);
  }

  async function deleteMuteRule(name: string): Promise<void> {
    await getMuteRule(name);
    await getClient().send(new DeleteAlarmMuteRuleCommand({ AlarmMuteRuleName: name }));
  }

  /**
   * DescribeAlarms does not say whether an alarm is muted, so the alarms list reads the targets
   * of the rules that are active now.
   */
  async function listMutedAlarms(): Promise<MutedAlarm[]> {
    const active = await listSummaries([ACTIVE_STATUS]);
    const rulesByAlarm = new Map<string, string[]>();
    for (const summary of active) {
      const rule = await findMuteRule(summary.name);
      for (const alarmName of rule?.alarmNames ?? []) {
        rulesByAlarm.set(alarmName, [...(rulesByAlarm.get(alarmName) ?? []), summary.name]);
      }
    }
    return [...rulesByAlarm].map(([alarmName, muteRuleNames]) => ({ alarmName, muteRuleNames }));
  }

  return {
    listMuteRules,
    getMuteRule,
    createMuteRule,
    updateMuteRule,
    deleteMuteRule,
    listMutedAlarms,
  };
}

export type MuteRulesService = ReturnType<typeof createMuteRulesService>;
